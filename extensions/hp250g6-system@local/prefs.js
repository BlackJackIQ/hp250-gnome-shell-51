import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const SYS_CTL = '/usr/local/bin/hp250g6-sys-ctl';

function runAsync(argv, cancellable, cb) {
    try {
        const p = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        p.communicate_utf8_async(null, cancellable, (proc, res) => {
            if (cancellable?.is_cancelled()) return;
            try {
                const [, out, err] = proc.communicate_utf8_finish(res);
                cb(proc.get_successful(), (out ?? '').trim(), (err ?? '').trim());
            } catch (_e) {
                if (!cancellable?.is_cancelled()) cb(false, '', String(_e));
            }
        });
    } catch (e) {
        if (!cancellable?.is_cancelled()) cb(false, '', String(e));
    }
}

export default class Hp250G6SystemPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const page = new Adw.PreferencesPage({
            title: 'Система и сеть',
            icon_name: 'network-wired-symbolic',
        });

        let closed = false;
        const cancellable = new Gio.Cancellable();
        window.connect('close-request', () => {
            closed = true;
            cancellable.cancel();
            return false;
        });

        const toast = msg => {
            if (!closed) window.add_toast(new Adw.Toast({title: msg, timeout: 3}));
        };
        const esc = s => GLib.markup_escape_text(String(s ?? ''), -1);
        let syncingUi = false;

        // 1. Network, DNS & Bluetooth
        const grpNet = new Adw.PreferencesGroup({title: 'Сеть, DNS, Wi-Fi AC 3168 и Bluetooth'});
        const btnRefresh = new Gtk.Button({
            icon_name: 'view-refresh-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Обновить системные показатели',
        });
        grpNet.set_header_suffix(btnRefresh);

        const swQuad9 = new Adw.SwitchRow({
            title: 'Шифрованный DNS Quad9 DoT (systemd-resolved)',
            subtitle: 'Строгий DNS-over-TLS без утечки на DHCP-DNS (/etc/systemd/resolved.conf.d/quad9.conf)',
        });
        const rowTcp = new Adw.ActionRow({title: 'Сетевой стек TCP (sysctl)', subtitle: 'Чтение…'});
        const rowWifi = new Adw.ActionRow({title: 'Wi-Fi Intel AC 3168 и Bluetooth', subtitle: 'Чтение…'});
        grpNet.add(swQuad9);
        grpNet.add(rowTcp);
        grpNet.add(rowWifi);
        page.add(grpNet);

        // 2. Memory & Storage
        const grpMem = new Adw.PreferencesGroup({title: 'Память (16 ГБ + zram0) и SATA SSD'});
        const swThp = new Adw.SwitchRow({
            title: 'THP defrag: defer+madvise (иначе madvise)',
            subtitle: 'Отзывчивость десктопа без пауз компакции (/etc/tmpfiles.d/hp250-mm.conf)',
        });
        const rowZram = new Adw.ActionRow({title: 'Своп в ОЗУ (zram0)', subtitle: 'Чтение…'});
        const rowVm = new Adw.ActionRow({title: 'Тюнинг памяти VM и SATA SSD', subtitle: 'Чтение…'});
        grpMem.add(swThp);
        grpMem.add(rowZram);
        grpMem.add(rowVm);
        page.add(grpMem);

        // 3. Maintenance, Keys Bridge & Kernel
        const grpSys = new Adw.PreferencesGroup({title: 'Службы, обслуживание и параметры ядра'});
        const swPaccache = new Adw.SwitchRow({
            title: 'Еженедельный таймер paccache.timer',
            subtitle: 'Регулярная очистка кэша пакетов pacman на SATA SSD 128 ГБ',
        });
        const rowJournal = new Adw.ActionRow({title: 'Журнал systemd (лимит 64M)', subtitle: 'Чтение…'});
        const btnVacuum = new Gtk.Button({label: 'Сжать до 20M', valign: Gtk.Align.CENTER});
        rowJournal.add_suffix(btnVacuum);

        const rowKernel = new Adw.ActionRow({title: 'Ядро, EFI, RMI4 и Watchdog', subtitle: 'Чтение…'});
        grpSys.add(swPaccache);
        grpSys.add(rowJournal);
        grpSys.add(rowKernel);
        page.add(grpSys);

        const refresh = () => {
            if (closed) return;
            runAsync([SYS_CTL, 'status'], cancellable, (ok, out) => {
                if (closed || !ok || !out) return;
                try {
                    const s = JSON.parse(out).system;
                    syncingUi = true;
                    swQuad9.active = Boolean(s.quad9_enabled);
                    rowTcp.subtitle = esc(`${s.tcp_cc} + ${s.qdisc} · буферы ${s.rmem_max_mb} МиБ · slow_start_after_idle=${s.tcp_slow_start} · mtu_probing=${s.tcp_mtu_probing}`);
                    rowWifi.subtitle = esc(`Wi-Fi ${s.wifi_regdom} (power_save=${s.wifi_powersave}) · DoT: ${s.dot_active ? 'да' : 'нет'} · Bluetooth FastConnectable: ${s.bt_fast_connect ? 'да' : 'нет'}`);
                    swThp.active = (s.thp_defrag === 'defer+madvise');
                    rowZram.subtitle = esc(s.zram || 'zram0 не активен');
                    rowVm.subtitle = esc(`THP=${s.thp_defrag} · watermark_boost=${s.wm_boost} · compaction=${s.compaction} · SATA=${s.sata_sched}`);
                    swPaccache.active = Boolean(s.paccache_active);
                    rowJournal.subtitle = esc(`Занято на диске: ${s.journal_size || '?'}`);
                    rowKernel.subtitle = esc(`Linux ${s.kernel} · nowatchdog: ${s.nowatchdog ? 'да' : 'нет'} · zswap=0: ${s.zswap_off ? 'да' : 'нет'} · efi=noruntime: ${s.efi_noruntime ? 'да' : 'нет'} · RMI4: ${s.rmi4_device ? 'да' : 'нет'}`);
                } catch (_e) {
                } finally {
                    syncingUi = false;
                }
            });
        };

        btnRefresh.connect('clicked', refresh);
        swQuad9.connect('notify::active', () => {
            if (syncingUi || closed) return;
            const desired = swQuad9.active;
            runAsync(['sudo', '-n', SYS_CTL, 'set-quad9', desired ? '1' : '0'], cancellable, (ok, _o, err) => {
                if (closed) return;
                toast(ok ? `Quad9 DoT: ${desired ? 'включён' : 'отключён'}` : `Ошибка DNS: ${err}`);
                refresh();
            });
        });
        swThp.connect('notify::active', () => {
            if (syncingUi || closed) return;
            const mode = swThp.active ? 'defer+madvise' : 'madvise';
            runAsync(['sudo', '-n', SYS_CTL, 'set-thp', mode], cancellable, (ok, _o, err) => {
                if (closed) return;
                toast(ok ? `THP defrag: ${mode}` : `Ошибка THP: ${err}`);
                refresh();
            });
        });
        swPaccache.connect('notify::active', () => {
            if (syncingUi || closed) return;
            const desired = swPaccache.active;
            runAsync(['sudo', '-n', SYS_CTL, 'set-paccache', desired ? '1' : '0'], cancellable, (ok, _o, err) => {
                if (closed) return;
                toast(ok ? `paccache.timer: ${desired ? 'включён' : 'отключён'}` : `Ошибка таймера: ${err}`);
                refresh();
            });
        });
        btnVacuum.connect('clicked', () => {
            runAsync(['sudo', '-n', SYS_CTL, 'vacuum-journal'], cancellable, (ok, _o, err) => {
                if (closed) return;
                toast(ok ? 'Журнал systemd сжат до 20 МиБ' : `Ошибка очистки: ${err}`);
                refresh();
            });
        });

        refresh();
        window.add(page);
    }
}
