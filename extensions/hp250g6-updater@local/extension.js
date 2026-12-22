import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

const WORKER_BIN = '/usr/local/bin/hp250g6-auto-update';
const LOG_PATH = GLib.build_filenamev([GLib.get_home_dir(), '.cache', 'hp250g6-updater.log']);

const DBUS_IFACE = `<node>
  <interface name="org.hp250g6.Updater">
    <method name="RunNow">
      <arg type="s" direction="out" name="status"/>
    </method>
    <signal name="Finished">
      <arg type="s" name="status"/>
      <arg type="i" name="count"/>
    </signal>
  </interface>
</node>`;

export default class Hp250G6UpdaterExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._timerId = 0;
        this._transientTimers = new Set();
        this._running = Boolean(this._running);
        this._source = null;
        this._sourceDestroyId = 0;

        this._dbus = Gio.DBusExportedObject.wrapJSObject(DBUS_IFACE, this);
        this._dbus.export(Gio.DBus.session, '/org/hp250g6/Updater');

        if (this._pendingResult) {
            const pending = this._pendingResult;
            this._pendingResult = null;
            this._handleResult(pending.data, pending.manual);
        }

        const stampFile = GLib.build_filenamev([GLib.get_user_runtime_dir(), 'hp250g6-updater-session-ran']);
        if (this._settings.get_boolean('auto-run-on-login') && !GLib.file_test(stampFile, GLib.FileTest.EXISTS)) {
            const delay = Math.max(5, Math.min(300, this._settings.get_int('startup-delay-sec')));
            this._timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
                this._timerId = 0;
                try { GLib.file_set_contents(stampFile, String(Date.now())); } catch (_e) {}
                this._runUpdate(false);
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    disable() {
        if (this._timerId) {
            GLib.Source.remove(this._timerId);
            this._timerId = 0;
        }
        if (this._transientTimers) {
            for (const tid of this._transientTimers)
                GLib.Source.remove(tid);
            this._transientTimers.clear();
        }
        if (this._dbus) {
            this._dbus.unexport();
            this._dbus = null;
        }
        if (this._source) {
            if (this._sourceDestroyId) {
                try { this._source.disconnect(this._sourceDestroyId); } catch (_e) {}
                this._sourceDestroyId = 0;
            }
            try { this._source.destroy(); } catch (_e) {}
            this._source = null;
        }
        this._settings = null;
    }

    RunNow() {
        if (this._running) return 'busy';
        this._runUpdate(true);
        return 'started';
    }

    _getSource() {
        if (!this._source) {
            this._source = new MessageTray.Source({
                title: 'Обновление системы',
                iconName: 'software-update-available-symbolic',
            });
            this._sourceDestroyId = this._source.connect('destroy', () => {
                this._source = null;
                this._sourceDestroyId = 0;
            });
            Main.messageTray.add(this._source);
        }
        return this._source;
    }

    _notifyPersistent(title, body, urgency, actions = [], transient = false) {
        const source = this._getSource();
        const notif = new MessageTray.Notification({
            source,
            title,
            body,
            sound: new MessageTray.Sound(null, 'message-new-instant'),
            isTransient: transient,
            resident: !transient,
            urgency,
        });
        for (const [label, cb] of actions) {
            notif.addAction(label, cb);
        }
        source.addNotification(notif);
        if (transient) {
            let alive = true;
            const did = notif.connect('destroy', () => {
                alive = false;
            });
            const tid = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 6, () => {
                this._transientTimers?.delete(tid);
                if (alive) {
                    try {
                        notif.disconnect(did);
                        notif.destroy(MessageTray.NotificationDestroyedReason.EXPIRED);
                    } catch (_e) {}
                }
                return GLib.SOURCE_REMOVE;
            });
            this._transientTimers?.add(tid);
        }
    }

    _spawnDetached(argv) {
        try {
            Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
        } catch (e) {
            logError(e, 'hp250g6-updater: spawn failed');
        }
    }

    _formatPackages(pkgs, limit = 8) {
        if (!Array.isArray(pkgs) || pkgs.length === 0) return '';
        const shown = pkgs.slice(0, limit).join('\n');
        return pkgs.length > limit ? `${shown}\n… и ещё ${pkgs.length - limit}` : shown;
    }

    _runUpdate(manual) {
        if (this._running || !this._settings) return;
        this._running = true;

        const mode = this._settings.get_string('mode') === 'check' ? 'check' : 'auto';
        const aur = this._settings.get_boolean('include-aur') ? '1' : '0';

        try {
            const argv = [WORKER_BIN, `--mode=${mode}`, `--aur=${aur}`];
            if (manual) argv.push('--force');
            const proc = Gio.Subprocess.new(
                argv,
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            proc.communicate_utf8_async(null, null, (p, res) => {
                this._running = false;
                try {
                    const [, stdout] = p.communicate_utf8_finish(res);
                    const lines = (stdout ?? '').trim().split('\n').filter(Boolean);
                    const last = lines.length > 0 ? lines[lines.length - 1] : '{}';
                    const data = JSON.parse(last);
                    if (!this._settings) {
                        this._pendingResult = {data, manual};
                        return;
                    }
                    this._handleResult(data, manual);
                } catch (e) {
                    logError(e, 'hp250g6-updater: parse worker output failed');
                    if (this._settings)
                        this._emitFinished('error', 0);
                }
            });
        } catch (e) {
            this._running = false;
            logError(e, 'hp250g6-updater: failed to launch worker');
            this._emitFinished('error', 0);
        }
    }

    _emitFinished(status, count) {
        try {
            this._dbus?.emit_signal('Finished', new GLib.Variant('(si)', [String(status), Number(count ?? 0)]));
        } catch (_e) {}
    }

    _handleResult(d, manual) {
        const status = d.status ?? 'error';
        const count = Number(d.count ?? 0);
        const logFile = d.log ?? LOG_PATH;
        const pacnew = Array.isArray(d.pacnew) ? d.pacnew : [];
        const pacnewNote = pacnew.length > 0 ? `\n\n⚠ Новые .pacnew:\n${pacnew.slice(0, 4).join('\n')}` : '';

        const openLog = () => {
            if (GLib.file_test(logFile, GLib.FileTest.EXISTS))
                this._spawnDetached(['gnome-text-editor', logFile]);
        };
        const openTermUpdate = () => this._spawnDetached([
            'ptyxis', '--', 'bash', '-lc', `${WORKER_BIN} --interactive; echo; /usr/local/bin/hp250g6-health; echo; read -rp "Нажмите Enter для закрытия..."`,
        ]);
        const doReboot = () => this._spawnDetached(['gnome-session-quit', '--reboot']);
        if (status === 'updated') {
            const rebootNote = d.needs_reboot ? '\n\n⚠ Обновлены ядро/прошивка/драйвер — рекомендуется перезагрузка.' : '';
            const body = `${this._formatPackages(d.packages, 8)}${pacnewNote}${rebootNote}`.trim();
            const actions = [['Открыть лог', openLog]];
            if (d.needs_reboot) actions.push(['Перезагрузить', doReboot]);
            this._notifyPersistent(`Обновлено пакетов: ${count}`, body, MessageTray.Urgency.NORMAL, actions);
        } else if (status === 'available') {
            const body = `${this._formatPackages(d.packages, 8)}${pacnewNote}`.trim();
            this._notifyPersistent(`Доступны обновления: ${count}`, body, MessageTray.Urgency.NORMAL, [['Обновить в терминале', openTermUpdate]]);
        } else if (status === 'busy') {
            if (manual) {
                this._notifyPersistent('Обновление уже выполняется', 'Другой процесс автообновления активен.', MessageTray.Urgency.NORMAL, [], true);
            }
            this._emitFinished('busy', 0);
            return;
        } else if (status === 'error') {
            const body = `Ошибка: ${d.error ?? 'неизвестная ошибка'}\n${this._formatPackages(d.packages, 4)}${pacnewNote}`.trim();
            this._notifyPersistent(
                'Ошибка автообновления системы',
                body,
                MessageTray.Urgency.CRITICAL,
                [['Открыть лог', openLog], ['Починить в терминале', openTermUpdate]]
            );
        } else if (status === 'up_to_date' && d.deferred === 'gaming') {
            if (manual) {
                this._notifyPersistent('Обновление отложено', 'Сейчас запущена игра.', MessageTray.Urgency.NORMAL, [], true);
            }
            this._emitFinished('deferred', 0);
            return;
        } else if (status === 'up_to_date' && (manual || this._settings.get_boolean('notify-when-empty'))) {
            this._notifyPersistent('Система актуальна', 'Новых пакетов нет.', MessageTray.Urgency.NORMAL, [], true);
        } else if (status === 'offline' && manual) {
            this._notifyPersistent('Нет сети', 'Не удалось проверить обновления системы.', MessageTray.Urgency.NORMAL, [], true);
        }

        this._emitFinished(status, count);
    }
}
