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

export default class Hp250G6CpuPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const page = new Adw.PreferencesPage({
            title: 'Процессор и RAPL',
            icon_name: 'computer-symbolic',
        });

        let closed = false;
        const cancellable = new Gio.Cancellable();
        const toast = msg => {
            if (!closed) window.add_toast(new Adw.Toast({title: msg, timeout: 3}));
        };
        const esc = s => GLib.markup_escape_text(String(s ?? ''), -1);
        let syncingUi = false;
        let refreshing = false;

        // 1. Live telemetry (auto-updates every 3s while window is open)
        const grpLive = new Adw.PreferencesGroup({
            title: 'Текущее состояние CPU (Pentium N4200)',
            description: 'Показатели обновляются автоматически каждые 3 секунды, пока открыто это окно.',
        });
        const btnRefresh = new Gtk.Button({
            icon_name: 'view-refresh-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Обновить телеметрию и перечитать поля',
        });
        grpLive.set_header_suffix(btnRefresh);

        const rowMetrics = new Adw.ActionRow({title: 'Частота, температура и governor', subtitle: 'Чтение…'});
        const rowRapl = new Adw.ActionRow({title: 'Лимиты RAPL (package-0)', subtitle: 'Чтение…'});
        const rowPower = new Adw.ActionRow({title: 'Питание и драйвер', subtitle: 'Чтение…'});
        grpLive.add(rowMetrics);
        grpLive.add(rowRapl);
        grpLive.add(rowPower);
        page.add(grpLive);

        const GOVS = ['schedutil', 'performance', 'powersave'];
        const grpFreq = new Adw.PreferencesGroup({title: 'Частоты и планировщик (intel_cpufreq)'});
        const govRow = new Adw.ComboRow({
            title: 'Губернатор CPU',
            subtitle: 'schedutil — рекомендуемый баланс для N4200',
            model: Gtk.StringList.new(GOVS),
        });
        const swTurbo = new Adw.SwitchRow({
            title: 'Intel Turbo Boost',
            subtitle: 'Разгон N4200 до 2.5 ГГц (/sys/devices/system/cpu/intel_pstate/no_turbo)',
        });
        grpFreq.add(govRow);
        grpFreq.add(swTurbo);
        page.add(grpFreq);

        const grpRapl = new Adw.PreferencesGroup({
            title: 'Лимиты мощности RAPL',
            description: 'Потолок 15 Вт (замер при 25 Вт показал пик 9.22 Вт / 2388 МГц / 70 °C). Сохраняется в 80-hp250g6-hw.rules.',
        });
        const spinPl1 = Adw.SpinRow.new_with_range(6, 15, 1);
        spinPl1.title = 'PL1 — длительный лимит (Вт)';
        spinPl1.subtitle = '6 Вт — сток N4200, 10 Вт — баланс, 15 Вт — максимум без троттлинга';
        const spinPl2 = Adw.SpinRow.new_with_range(6, 15, 1);
        spinPl2.title = 'PL2 — кратковременный буст (Вт)';
        grpRapl.add(spinPl1);
        grpRapl.add(spinPl2);

        const rowRaplAct = new Adw.ActionRow({
            title: 'Пресеты и применение RAPL',
            subtitle: 'Кнопки пресетов подставляют значения выше; сохранение по кнопке «Применить»',
        });
        const btnRapl6 = new Gtk.Button({label: '6 / 10', valign: Gtk.Align.CENTER});
        const btnRapl10 = new Gtk.Button({label: '10 / 15', valign: Gtk.Align.CENTER});
        const btnRapl15 = new Gtk.Button({label: '15 / 15', valign: Gtk.Align.CENTER});
        const btnRaplApply = new Gtk.Button({label: 'Применить', valign: Gtk.Align.CENTER});
        btnRaplApply.add_css_class('suggested-action');
        rowRaplAct.add_suffix(btnRapl6);
        rowRaplAct.add_suffix(btnRapl10);
        rowRaplAct.add_suffix(btnRapl15);
        rowRaplAct.add_suffix(btnRaplApply);
        grpRapl.add(rowRaplAct);
        page.add(grpRapl);

        const refresh = (syncInputs = false) => {
            if (closed || (refreshing && !syncInputs)) return;
            refreshing = true;
            runAsync([SYS_CTL, 'status'], cancellable, (ok, out) => {
                refreshing = false;
                if (closed || !ok || !out) return;
                try {
                    const c = JSON.parse(out).cpu;
                    rowMetrics.subtitle = esc(`${c.governor} · ${c.freq_mhz ?? '?'} МГц · ${c.temp_c ?? '?'} °C (${c.thermal_zone ?? 'cpu'})`);
                    rowRapl.subtitle = esc(`PL1: ${c.pl1_w} Вт · PL2: ${c.pl2_w} Вт · Turbo: ${c.no_turbo ? 'выкл' : 'вкл'}`);
                    rowPower.subtitle = esc(`Питание от сети (без батареи) · ${c.driver} · load1: ${c.load1}`);
                    if (syncInputs) {
                        syncingUi = true;
                        const gi = GOVS.indexOf(c.governor);
                        if (gi >= 0) govRow.selected = gi;
                        swTurbo.active = !c.no_turbo;
                        if (c.pl1_w >= 6 && c.pl1_w <= 15) spinPl1.value = c.pl1_w;
                        if (c.pl2_w >= 6 && c.pl2_w <= 15) spinPl2.value = c.pl2_w;
                        syncingUi = false;
                    }
                } catch (_e) {
                    syncingUi = false;
                }
            });
        };

        const pendingTimers = new Set();
        const delayedRefresh = (ms = 400) => {
            if (closed) return;
            const tid = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
                pendingTimers.delete(tid);
                if (!closed) refresh(false);
                return GLib.SOURCE_REMOVE;
            });
            pendingTimers.add(tid);
        };
        let timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3, () => {
            if (closed) return GLib.SOURCE_REMOVE;
            refresh(false);
            return GLib.SOURCE_CONTINUE;
        });
        window.connect('close-request', () => {
            closed = true;
            cancellable.cancel();
            if (timerId) {
                GLib.Source.remove(timerId);
                timerId = 0;
            }
            for (const tid of pendingTimers) GLib.Source.remove(tid);
            pendingTimers.clear();
            return false;
        });

        btnRefresh.connect('clicked', () => refresh(true));
        govRow.connect('notify::selected', () => {
            if (syncingUi || closed) return;
            const g = GOVS[govRow.selected];
            if (!g) return;
            runAsync(['sudo', '-n', SYS_CTL, 'set-governor', g], cancellable, ok => {
                if (closed) return;
                toast(ok ? `Губернатор CPU: ${g}` : 'Ошибка смены губернатора');
                delayedRefresh(300);
            });
        });
        swTurbo.connect('notify::active', () => {
            if (syncingUi || closed) return;
            const desired = swTurbo.active;
            runAsync(['sudo', '-n', SYS_CTL, 'set-turbo', desired ? '1' : '0'], cancellable, ok => {
                if (closed) return;
                toast(ok ? `Turbo Boost: ${desired ? 'вкл' : 'выкл'}` : 'Ошибка записи Turbo');
                refresh(false);
            });
        });
        btnRapl6.connect('clicked', () => { spinPl1.value = 6; spinPl2.value = 10; toast('Выбран пресет 6 / 10 Вт — нажмите «Применить»'); });
        btnRapl10.connect('clicked', () => { spinPl1.value = 10; spinPl2.value = 15; toast('Выбран пресет 10 / 15 Вт — нажмите «Применить»'); });
        btnRapl15.connect('clicked', () => { spinPl1.value = 15; spinPl2.value = 15; toast('Выбран пресет 15 / 15 Вт — нажмите «Применить»'); });
        btnRaplApply.connect('clicked', () => {
            const p1 = Math.round(spinPl1.value);
            const p2 = Math.round(spinPl2.value);
            runAsync(['sudo', '-n', SYS_CTL, 'set-rapl', String(p1), String(p2)], cancellable, (ok, out, err) => {
                if (closed) return;
                toast(ok ? (out || `RAPL ${p1}/${p2} Вт применён`) : `Ошибка RAPL: ${err}`);
                refresh(true);
            });
        });

        refresh(true);
        window.add(page);
    }
}
