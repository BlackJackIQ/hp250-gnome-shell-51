import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const HOME = GLib.get_home_dir();
const APPS_DIR = GLib.build_filenamev([HOME, '.local', 'share', 'applications']);

function sw(settings, key, title, subtitle = '') {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function readText(path) {
    try {
        const [ok, bytes] = GLib.file_get_contents(path);
        if (ok) return new TextDecoder('utf-8').decode(bytes).trim();
    } catch (_e) {}
    return '';
}

export default class Hp250G6ShellPolishPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({
            title: 'Оболочка и приложения',
            icon_name: 'preferences-desktop-appearance-symbolic',
        });


        const esc = s => GLib.markup_escape_text(String(s ?? ''), -1);

        // 1. Layout, panel & screenshots
        const grpKbd = new Adw.PreferencesGroup({title: 'Панель, TN-стиль, раскладка и скриншоты'});
        grpKbd.add(sw(
            settings, 'sync-tn-theme',
            'Синхронизировать TN-тему и курсор с Тёмным стилем GNOME',
            'Светлая: adw-gtk3 + Bibata-Modern-Classic · Тёмная: adw-gtk3-dark + Bibata-Modern-Ice'
        ));
        grpKbd.add(sw(settings, 'clean-layout-names', 'Убирать «(США)» из названия раскладки'));
        grpKbd.add(sw(
            settings, 'english-screenshots-dir',
            'Сохранять скриншоты в Pictures/Screenshots',
            'Перенаправляет встроенный скриншотер GNOME из «Снимки экрана» в английскую папку Screenshots'
        ));
        grpKbd.add(sw(
            settings, 'hide-a11y-icon',
            'Скрывать иконку «Специальные возможности» в панели',
            'Убирает значок человечка в верхней панели даже при включённом масштабе шрифта'
        ));
        page.add(grpKbd);

        // 2. Quick Settings
        const grpQs = new Adw.PreferencesGroup({
            title: 'Шторка быстрых настроек (Quick Settings)',
            description: 'Изменения применяются на лету без перезахода в GNOME.',
        });
        grpQs.add(sw(settings, 'qs-filter-enabled', 'Включить фильтр тайлов шторки'));
        grpQs.add(sw(settings, 'qs-show-wifi', 'Wi-Fi'));
        grpQs.add(sw(settings, 'qs-show-bluetooth', 'Bluetooth'));
        grpQs.add(sw(settings, 'qs-show-dark-style', 'Тёмный стиль'));
        grpQs.add(sw(settings, 'qs-show-night-light', 'Ночной свет'));
        grpQs.add(sw(settings, 'qs-show-airplane', 'Режим в самолёте'));
        grpQs.add(sw(settings, 'qs-show-dnd', 'Не беспокоить'));
        grpQs.add(sw(settings, 'qs-show-others', 'Показывать прочие тайлы', 'VPN, проводная сеть и дополнительные системные кнопки'));
        page.add(grpQs);

        // 4. Desktop & app tweaks inspector
        const grpInsp = new Adw.PreferencesGroup({
            title: 'Инспектор настроек GNOME и приложений',
            description: 'Прозрачный просмотр пользовательских твиков рабочего стола.',
        });
        const mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
        const mediaKeys = new Gio.Settings({schema_id: 'org.gnome.settings-daemon.plugins.media-keys'});
        const folders = new Gio.Settings({schema_id: 'org.gnome.desktop.app-folders'});

        const swTiling = new Adw.SwitchRow({
            title: 'Штатный тайлинг краёв GNOME (edge-tiling)',
            subtitle: 'Прилипание окон к краям без сторонних попапов',
        });
        mutter.bind('edge-tiling', swTiling, 'active', Gio.SettingsBindFlags.DEFAULT);
        grpInsp.add(swTiling);

        const rowLock = new Adw.ActionRow({
            title: 'Блокировка экрана (Fn+F9)',
            subtitle: esc(`Сочетание: ${mediaKeys.get_strv('screensaver').join(', ') || 'не задано'}`),
        });
        const folderLabels = {Utilities: 'Служебные', System: 'Системные', Technical: 'Технические'};
        const folderNames = folders.get_strv('folder-children').map(f => folderLabels[f] ?? f);
        let hiddenCount = 0;
        try {
            const dir = Gio.File.new_for_path(APPS_DIR);
            const en = dir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
            try {
                let fi;
                while ((fi = en.next_file(null)) !== null) {
                    const n = fi.get_name();
                    if (n.endsWith('.desktop') && readText(`${APPS_DIR}/${n}`).includes('NoDisplay=true'))
                        hiddenCount++;
                }
            } finally {
                try { en.close(null); } catch (_e) {}
            }
        } catch (_e) {}
        const rowFolders = new Adw.ActionRow({
            title: 'Папки меню приложений',
            subtitle: esc(`${folderNames.join(' · ') || 'нет папок'}${hiddenCount > 0 ? ` · скрыто тех. утилит: ${hiddenCount}` : ''}`),
        });

        // Zen Twilight status
        const zenPol = readText('/opt/zen-twilight-bin/distribution/policies.json')
            || readText('/opt/zen-browser-bin/distribution/policies.json');
        const zenKind = GLib.file_test('/opt/zen-twilight-bin/zen-bin', GLib.FileTest.EXISTS) ? 'Zen Twilight' : 'Zen Browser';
        const rowZen = new Adw.ActionRow({
            title: zenKind,
            subtitle: esc(`VA-API: ${zenPol.includes('vaapi') ? 'вкл' : 'нет'} · RAM-кэш: ${zenPol.includes('524288') ? '512 МиБ' : 'сток'}`),
        });
        const iface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const rowTheme = new Adw.ActionRow({
            title: 'Текущий стиль TN 1366×768',
            subtitle: esc(`Схема: ${iface.get_string('color-scheme')} · GTK: ${iface.get_string('gtk-theme')} · Курсор: ${iface.get_string('cursor-theme')}`),
        });
        grpInsp.add(rowTheme);
        grpInsp.add(rowLock);
        grpInsp.add(rowFolders);
        grpInsp.add(rowZen);
        page.add(grpInsp);
        window.add(page);
    }
}
