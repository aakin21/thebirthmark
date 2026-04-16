// ─── i18n — TR / EN ──────────────────────────────────────────────────────────

export type Lang = 'tr' | 'en';

let _lang: Lang = 'en';

// Initialise from localStorage if available (browser env)
try { _lang = (localStorage.getItem('tbLang') as Lang) ?? 'en'; } catch { /* non-browser */ }

export const getLang = (): Lang => _lang;

export function setLang(lang: Lang): void {
  _lang = lang;
  try { localStorage.setItem('tbLang', lang); } catch { /* non-browser */ }
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const str = (STRINGS[_lang] ?? STRINGS.tr)[key] ?? STRINGS.tr[key] ?? key;
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

// ─── String table ─────────────────────────────────────────────────────────────

const STRINGS: Record<Lang, Record<string, string>> = {
  tr: {
    // ── Overworld HUD ──────────────────────────────────────────────────────────
    hud_day:           'GÜN {n}',
    hud_gold:          'ALTIN: {n}',
    hud_army:          'ORDU: {n}',
    hud_fame:          'ŞÖHRET: {fame}  ARANAN: {wanted}',
    hud_save:          '[ KAYDET ]',
    hud_army_btn:      '[ORDU]',
    hud_stat_btn:      '[ LV{lv} ]',
    hud_stat_pts:      '[ LV{lv} · {pts} PUAN! ]',
    hud_lang:          'EN',

    // ── Overworld menus ────────────────────────────────────────────────────────
    menu_attack:       '⚔  Saldır!',
    menu_flee:         '↩  Kaç',
    menu_retreat:      '↩  Geri çekil',
    menu_scout:        '👁  Keşfet',
    menu_talk:         '💬  Konuş',
    menu_roamer_title: 'Haydut Grubu · {race}\n{count} kişi · Sv{lv}',
    menu_camp_title:   'Haydut Yuvası',
    menu_camp_unknown: '??? · Sv{lv}',
    menu_camp_known:   '{race} — {count} kişi · Sv{lv}',
    menu_lord_title:   '{name}',
    menu_lord_army:    '{count} kişilik ordu',

    // ── City / Taverna ─────────────────────────────────────────────────────────
    city_leave:        '[ ŞEHRİ TERK ET ]',
    city_gold:         'ALTIN: {n}g',
    dest_enter:        '[gir]',
    dest_taverna:      'Taverna',
    dest_pazar:        'Pazar',
    dest_lord:         'Lord Konağı',

    npc_bartender:     'Hancı',
    npc_drunk:         'Sarhoş',
    npc_informant:     'Duyum Satıcısı',
    taverna_exit:      '[ ÇIKIŞ ]',

    dlg_save:          '[ Manuel Kayıt ]',
    dlg_thanks:        '[ Tamam, sağol ]',
    dlg_cancel:        '[ Vazgeçtim ]',
    dlg_understood:    '[ Anlaşılan... ]',
    dlg_ok:            '[ İyi ]',
    dlg_dismiss:       '[ Ayrıl ]',
    dlg_later:         '[ Belki sonra ]',
    dlg_continue:      '[ Devam ]',
    dlg_done:          '[ Saygıyla Dinledim ]',
    dlg_join:          '[ Ekibe Katıl — {cost}g ]',
    dlg_join_free:     '[ Ekibe Katıl ]',

    info_lord_cost:    'Lord hakkında duyum — 150g',
    info_bandit_cost:  'Haydut haberleri — 50g',
    info_saved:        'Kaydedildi',
    info_received:     'Duyum alındı',
    recruit_units:     '{n} birim — {cost}g',
    recruit_cancel:    '[ Vazgeç ]',

    dismiss_went:      '{name} ayrıldı. {city}\'a gitti.',

    // ── CityCenterScene ───────────────────────────────────────────────────────
    cs_lord_recovering:'Lord yenilgisinden toparlanıyor.\n{days} gün sonra hazır.',
    cs_lord_ready:     'Lord ordusu hazır. Meydan okumak ister misin?',
    cs_lord_challenge: '[ MEYDAN OKU ]',
    cs_close:          '[ KAPAT ]',

    // ── CityScene ─────────────────────────────────────────────────────────────
    cs_leave:          '[ Şehri Terk Et ]',
    cs_gold:           'ALTIN: {n}g',
    cs_army:           'ORDU: {n}',
    cs_tab_taverna:    'Taverna',
    cs_tab_pazar:      'Pazar',
    cs_tab_lord:       'Lord Konağı',
    cs_biz_header_name:   'İŞLETME',
    cs_biz_header_cost:   'MALİYET',
    cs_biz_header_daily:  'GÜN/GELİR',
    cs_biz_header_status: 'DURUM',
    cs_biz_owned:      '[SAHİBİ]',
    cs_biz_buy:        '[ Satın Al ]',
    cs_squads:         'BİRLİKLER',
    stat_all_distributed: 'Tüm puanlar dağıtıldı',
    cs_lord_checkpoint:'Checkpoint: {cp} / {needed}',
    cs_lord_fame_warn: '! Fame 100 altında — lord seni ciddiye almaz.',
    cs_lord_wanted_warn: '! Aranan değerin yüksek — diplomatik şans azalıyor.',

    // ── BattleScene HUD ───────────────────────────────────────────────────────
    battle_hero:       'HERO  {hp}/{maxHp}',
    battle_ally:       'DOST {n}',
    battle_enemy:      'DÜŞMAN {n}',
    battle_selected:   '[ {n} seçili ]',
    battle_zoom:       'x{z}  [F=fit]',
    battle_win:        'ZAFER\n\n[tikla devam et]',
    battle_lose:       'YENİLGİ\n\n[tikla yeniden başla]',
    btn_all:           '[TÜM]',
    btn_no_squad:      '[BİRLİKSİZ]',
    btn_companions:    '[YOLDAŞLAR]',
    btn_flag:          '[BAYRAK]',
    formation_line:    'HUCUM',
    formation_shield:  'KALKAN',
    formation_square:  'KARE',
    formation_skirmish:'DAGITIK',

    // ── HeroCreateScene ───────────────────────────────────────────────────────
    hc_title:          'KARAKTER OLUŞTUR',
    hc_looks:          'GÖRÜNÜM',
    hc_random:         '🎲  RANDOM',
    hc_confirm:        'ONAYLA  →',
    hc_skin:           'TEN RENGİ',
    hc_hair:           'SAÇ',
    hc_top:            'ÜSTÜ',
    hc_bottom:         'ALTI',
    hc_shoes:          'AYAKKABI',
    dir_front:         'ÖNDEN',
    dir_left:          'SOLDAN',
    dir_back:          'ARKADAN',
    dir_right:         'SAĞDAN',

    // ── ArmyScene ─────────────────────────────────────────────────────────────
    army_title:        'ORDU YÖNETİMİ',
    army_pool:         'HAVUZ:',
    army_new:          '[+ YENİ BİRLİK]',
    army_save:         '[KAYDET]',
    army_delete:       '[SİL]',
    army_unnamed:      'Seçim',

    // ── HeroStatScene ─────────────────────────────────────────────────────────
    stat_title:        'KAHRAMAN GELİŞİMİ',
    stat_level:        'Seviye {lv}  ·  Toplam puan: {total}',
    stat_xp:           'XP: {xp} / {needed}',
    stat_free:         '{n} puan dağıtılabilir',
    stat_save:         '[ Kaydet ve Kapat ]',
    stat_cancel:       '[ İptal ]',
    cat_combat:        'SAVAŞ',
    cat_leadership:    'LİDERLİK',
    cat_diplomacy:     'DİPLOMASİ',
    cat_stealth:       'GİZLİLİK',

    // ── Map unit labels ───────────────────────────────────────────────────────
    map_units:         '{n} kişi',
    map_army:          '{n} asker',
    map_fighting:      'SAVAŞ',
  },

  en: {
    // ── Overworld HUD ──────────────────────────────────────────────────────────
    hud_day:           'DAY {n}',
    hud_gold:          'GOLD: {n}',
    hud_army:          'ARMY: {n}',
    hud_fame:          'FAME: {fame}  WANTED: {wanted}',
    hud_save:          '[ SAVE ]',
    hud_army_btn:      '[ARMY]',
    hud_stat_btn:      '[ LV{lv} ]',
    hud_stat_pts:      '[ LV{lv} · {pts} PTS! ]',
    hud_lang:          'TR',

    // ── Overworld menus ────────────────────────────────────────────────────────
    menu_attack:       '⚔  Attack!',
    menu_flee:         '↩  Flee',
    menu_retreat:      '↩  Retreat',
    menu_scout:        '👁  Scout',
    menu_talk:         '💬  Talk',
    menu_roamer_title: 'Bandit Group · {race}\n{count} units · Lv{lv}',
    menu_camp_title:   'Bandit Camp',
    menu_camp_unknown: '??? · Lv{lv}',
    menu_camp_known:   '{race} — {count} units · Lv{lv}',
    menu_lord_title:   '{name}',
    menu_lord_army:    'Army of {count}',

    // ── City / Taverna ─────────────────────────────────────────────────────────
    city_leave:        '[ LEAVE CITY ]',
    city_gold:         'GOLD: {n}g',
    dest_enter:        '[enter]',
    dest_taverna:      'Tavern',
    dest_pazar:        'Market',
    dest_lord:         "Lord's Manor",

    npc_bartender:     'Innkeeper',
    npc_drunk:         'Drunkard',
    npc_informant:     'Informant',
    taverna_exit:      '[ EXIT ]',

    dlg_save:          '[ Manual Save ]',
    dlg_thanks:        '[ Thanks ]',
    dlg_cancel:        '[ Never mind ]',
    dlg_understood:    '[ Understood... ]',
    dlg_ok:            '[ Ok ]',
    dlg_dismiss:       '[ Dismiss ]',
    dlg_later:         '[ Maybe later ]',
    dlg_continue:      '[ Continue ]',
    dlg_done:          '[ I have listened ]',
    dlg_join:          '[ Join Party — {cost}g ]',
    dlg_join_free:     '[ Join Party ]',

    info_lord_cost:    'Lord intel — 150g',
    info_bandit_cost:  'Bandit news — 50g',
    info_saved:        'Saved',
    info_received:     'Intel received',
    recruit_units:     '{n} units — {cost}g',
    recruit_cancel:    '[ Cancel ]',

    dismiss_went:      '{name} left. Headed to {city}.',

    // ── CityCenterScene ───────────────────────────────────────────────────────
    cs_lord_recovering:"Lord is recovering from defeat.\n{days} days remaining.",
    cs_lord_ready:     "Lord's army is ready. Do you wish to challenge?",
    cs_lord_challenge: '[ CHALLENGE ]',
    cs_close:          '[ CLOSE ]',

    // ── CityScene ─────────────────────────────────────────────────────────────
    cs_leave:          '[ Leave City ]',
    cs_gold:           'GOLD: {n}g',
    cs_army:           'ARMY: {n}',
    cs_tab_taverna:    'Tavern',
    cs_tab_pazar:      'Market',
    cs_tab_lord:       "Lord's Manor",
    cs_biz_header_name:   'BUSINESS',
    cs_biz_header_cost:   'COST',
    cs_biz_header_daily:  'DAILY',
    cs_biz_header_status: 'STATUS',
    cs_biz_owned:      '[OWNED]',
    cs_biz_buy:        '[ Buy ]',
    cs_squads:         'SQUADS',
    stat_all_distributed: 'All points distributed',
    cs_lord_checkpoint:'Checkpoint: {cp} / {needed}',
    cs_lord_fame_warn: '! Fame below 100 — lord does not take you seriously.',
    cs_lord_wanted_warn: '! High wanted level — diplomatic odds reduced.',

    // ── BattleScene HUD ───────────────────────────────────────────────────────
    battle_hero:       'HERO  {hp}/{maxHp}',
    battle_ally:       'ALLY {n}',
    battle_enemy:      'ENEMY {n}',
    battle_selected:   '[ {n} selected ]',
    battle_zoom:       'x{z}  [F=fit]',
    battle_win:        'VICTORY\n\n[tap to continue]',
    battle_lose:       'DEFEAT\n\n[tap to restart]',
    btn_all:           '[ALL]',
    btn_no_squad:      '[NO SQUAD]',
    btn_companions:    '[COMPANIONS]',
    btn_flag:          '[FLAG]',
    formation_line:    'LINE',
    formation_shield:  'SHIELD',
    formation_square:  'SQUARE',
    formation_skirmish:'SKIRMISH',

    // ── HeroCreateScene ───────────────────────────────────────────────────────
    hc_title:          'CREATE CHARACTER',
    hc_looks:          'APPEARANCE',
    hc_random:         '🎲  RANDOM',
    hc_confirm:        'CONFIRM  →',
    hc_skin:           'SKIN',
    hc_hair:           'HAIR',
    hc_top:            'TOP',
    hc_bottom:         'BOTTOM',
    hc_shoes:          'SHOES',
    dir_front:         'FRONT',
    dir_left:          'LEFT',
    dir_back:          'BACK',
    dir_right:         'RIGHT',

    // ── ArmyScene ─────────────────────────────────────────────────────────────
    army_title:        'ARMY MANAGEMENT',
    army_pool:         'POOL:',
    army_new:          '[+ NEW UNIT]',
    army_save:         '[SAVE]',
    army_delete:       '[DELETE]',
    army_unnamed:      'Select',

    // ── HeroStatScene ─────────────────────────────────────────────────────────
    stat_title:        'HERO DEVELOPMENT',
    stat_level:        'Level {lv}  ·  Total points: {total}',
    stat_xp:           'XP: {xp} / {needed}',
    stat_free:         '{n} points to distribute',
    stat_save:         '[ Save & Close ]',
    stat_cancel:       '[ Cancel ]',
    cat_combat:        'COMBAT',
    cat_leadership:    'LEADERSHIP',
    cat_diplomacy:     'DIPLOMACY',
    cat_stealth:       'STEALTH',

    // ── Map unit labels ───────────────────────────────────────────────────────
    map_units:         '{n} units',
    map_army:          '{n} troops',
    map_fighting:      'FIGHT',
  },
};
