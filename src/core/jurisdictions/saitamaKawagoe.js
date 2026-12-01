/**
 * 埼玉県川越市で申請するときの「申請先・手数料・払い方・手順」のデータ（許可種別ごと）。
 *
 * 川越市は中核市のため、同じ川越市内の案件でも申請先が埼玉県・川越市・警察署・国に分かれる。
 * ここではその振り分けと、窓口・手数料を公式情報源の出典つきで1か所にまとめる
 * （docs/adr/0022-kawagoe-jurisdiction.md）。判定（合否）には使わず、案内・書類の下書きにだけ使う。
 *
 * 【根拠・出典】（すべて 2026-12-01 に確認。窓口・手数料は変わるため、提出前に必ず窓口へ確認する）
 * - 建設業許可: 埼玉県「建設業許可申請の手引き はじめに」 https://www.pref.saitama.lg.jp/documents/44992/002_hajimeni_202504.pdf
 *   / 手数料のキャッシュレス収納 https://www.pref.saitama.lg.jp/a1002/kensetugyo/cashless.html
 *   / 電子申請（JCIP） https://www.pref.saitama.lg.jp/a1002/kensetugyo/denshi.html
 * - 経営事項審査: https://www.pref.saitama.lg.jp/a1002/keishin/02_tesuuryou.html
 *   / https://www.pref.saitama.lg.jp/a1002/keishin/05_uketukeyoyaku.html
 * - 飲食店営業許可: 川越市「新たに食品営業を始める方」 https://www.city.kawagoe.saitama.jp/sangyo/b-shokuhin/1012381/1012386.html
 *   / 川越市「許可業種と手数料」 https://www.city.kawagoe.saitama.jp/sangyo/b-shokuhin/1012381/1012389.html
 *   / 埼玉県「食品営業に関する許可・届出」（川越市は川越市保健所の担当） https://www.pref.saitama.lg.jp/a0708/eigyokyoka/index.html
 * - 産業廃棄物処理業: 川越市「産業廃棄物処理業 許可申請等の手引き（令和8年2月）」 https://www.city.kawagoe.saitama.jp/_res/projects/default_project/_page_/001/012/269/tebiki-0802.pdf
 *   / 埼玉県「産業廃棄物処理業の許可等窓口」 https://www.pref.saitama.lg.jp/a0506/sanpai-madoguchi.html
 * - 住宅宿泊事業: 埼玉県「住宅宿泊事業法に関する事務の移譲について」 https://www.pref.saitama.lg.jp/a0806/minpaku/jutaku-shukuhaku08.html
 *   / 埼玉県「住宅宿泊事業（民泊）について」 https://www.pref.saitama.lg.jp/a0806/minpaku/jutaku-shukuhaku00.html
 * - 農地転用: 埼玉県「農地転用許可制度の概要」 https://www.pref.saitama.lg.jp/a0901/nouten.html
 * - 古物商許可: 埼玉県警察「古物営業に関する申請手続き」 https://www.police.pref.saitama.lg.jp/c0050/shinse/kobutsu.html
 *   / 申請書ダウンロード https://www.police.pref.saitama.lg.jp/c0050/shinse/download-kobutu.html
 *   / 埼玉県公安委員会「古物商に関する事項」 https://www.pref.saitama.lg.jp/kouaniinkai/kobutu/kobutu.html
 * - 在留資格（技人国・特定技能）: 出入国在留管理庁「東京出入国在留管理局」 https://www.moj.go.jp/isa/about/region/tokyo/index.html
 */

/** データを公式情報源で確認した日。見直しの目安（半年）に使う。 */
export const KAWAGOE_CHECKED_ON = "2026-12-01";

/** この地域の表示名。 */
export const KAWAGOE_AREA_LABEL = "埼玉県川越市";

/**
 * @typedef {Object} JurisdictionWindow 窓口
 * @property {string} name 窓口名
 * @property {string} [address] 所在地
 * @property {string} [tel] 電話番号
 * @property {string} [hours] 受付時間
 */

/**
 * @typedef {Object} JurisdictionFee 手数料1件
 * @property {string} label 何の手数料か
 * @property {number | null} amountYen 金額（円）。公式情報源で確かめられていない場合は null
 * @property {string} [note] 補足
 */

/**
 * @typedef {Object} JurisdictionSource 出典
 * @property {string} title
 * @property {string} url
 */

/**
 * @typedef {Object} JurisdictionGuide 1つの許可種別の、この地域での申請先の案内
 * @property {string} licenseCategory 許可種別（licenseCategory と同じキー）
 * @property {string} procedureName 手続きの名前
 * @property {string} authority 許可・受理をする行政庁
 * @property {JurisdictionWindow[]} windows 申請・相談の窓口
 * @property {JurisdictionFee[]} fees 手数料
 * @property {string} payment 手数料の払い方
 * @property {string[]} steps 申請の進め方・注意点
 * @property {string[]} unverified 公式情報源でまだ確かめられていないこと（窓口で確認する）
 * @property {JurisdictionSource[]} sources 出典
 * @property {string} checkedOn 出典を確認した日（YYYY-MM-DD）
 */

const SAITAMA_KENSETSU_WINDOW = {
  name: "埼玉県 県土整備部 建設管理課 建設業担当（県庁第二庁舎3階）",
  address: "〒330-9301 さいたま市浦和区高砂3-15-1",
  tel: "048-830-5176",
  hours: "平日 9:00〜11:00、13:00〜16:15（祝日・12/29〜1/3を除く）",
};

/**
 * 川越市の飲食店営業などの許可手数料（川越市「許可業種と手数料」。新規申請・継続申請）。
 * @type {Readonly<Record<string, {shinki: number, keizoku: number}>>}
 */
export const KAWAGOE_SHOKUHIN_FEES = Object.freeze({
  飲食店営業: { shinki: 17600, keizoku: 14000 },
  調理機能を有する自動販売機による営業: { shinki: 6800, keizoku: 5400 },
  食肉販売業: { shinki: 10700, keizoku: 8500 },
  魚介類販売業: { shinki: 10700, keizoku: 8500 },
  魚介類競り売り営業: { shinki: 24500, keizoku: 19600 },
  集乳業: { shinki: 10700, keizoku: 8500 },
  乳処理業: { shinki: 24500, keizoku: 19600 },
  特別牛乳搾取処理業: { shinki: 24500, keizoku: 19600 },
  食肉処理業: { shinki: 24500, keizoku: 19600 },
  食品の放射線照射業: { shinki: 24500, keizoku: 19600 },
  菓子製造業: { shinki: 15400, keizoku: 12300 },
  アイスクリーム類製造業: { shinki: 15400, keizoku: 12300 },
  乳製品製造業: { shinki: 24500, keizoku: 19600 },
  清涼飲料水製造業: { shinki: 24500, keizoku: 19600 },
  食肉製品製造業: { shinki: 24500, keizoku: 19600 },
  水産製品製造業: { shinki: 24500, keizoku: 19600 },
  氷雪製造業: { shinki: 24500, keizoku: 19600 },
  液卵製造業: { shinki: 15400, keizoku: 12300 },
  食用油脂製造業: { shinki: 24500, keizoku: 19600 },
  みそ又はしょうゆ製造業: { shinki: 17600, keizoku: 14000 },
  酒類製造業: { shinki: 17600, keizoku: 14000 },
  豆腐製造業: { shinki: 15400, keizoku: 12300 },
  納豆製造業: { shinki: 15400, keizoku: 12300 },
  麺類製造業: { shinki: 15400, keizoku: 12300 },
  そうざい製造業: { shinki: 24500, keizoku: 19600 },
  複合型そうざい製造業: { shinki: 35000, keizoku: 28000 },
  冷凍食品製造業: { shinki: 24500, keizoku: 19600 },
  複合型冷凍食品製造業: { shinki: 35000, keizoku: 28000 },
  漬物製造業: { shinki: 15400, keizoku: 12300 },
  密封包装食品製造業: { shinki: 24500, keizoku: 19600 },
  食品の小分け業: { shinki: 15400, keizoku: 12300 },
  添加物製造業: { shinki: 24500, keizoku: 19600 },
});

/**
 * 川越市の産業廃棄物処理業の許可申請手数料（川越市の手引き。令和6年2月1日現在）。
 */
export const KAWAGOE_SANPAI_FEES = Object.freeze({
  収集運搬業: { shinki: 81000, koushin: 73000, henkou: 71000 },
  処分業: { shinki: 100000, koushin: 94000, henkou: 92000 },
  特別管理収集運搬業: { shinki: 81000, koushin: 74000, henkou: 72000 },
  特別管理処分業: { shinki: 100000, koushin: 95000, henkou: 95000 },
});

const SANPAI_KAWAGOE_WINDOW = {
  name: "川越市 環境部 産業廃棄物指導課 審査担当（川越市資源化センター内）",
  address: "〒350-0815 川越市大字鯨井782番地3",
  tel: "049-239-7007",
  hours: "予約制（行政機関の休日は不可）",
};

const SANPAI_SAITAMA_WINDOW = {
  name: "埼玉県 環境部 産業廃棄物指導課（収集運搬業担当）",
  address: "〒330-9301 さいたま市浦和区高砂3-15-1",
  tel: "048-830-3026",
};

/** @type {Readonly<Record<string, JurisdictionGuide>>} */
export const KAWAGOE_GUIDES = Object.freeze({
  construction: {
    licenseCategory: "construction",
    procedureName: "建設業許可（知事許可）",
    authority: "埼玉県知事（営業所が埼玉県内だけの場合。2つ以上の都道府県に営業所があれば国土交通大臣許可）",
    windows: [SAITAMA_KENSETSU_WINDOW],
    fees: [{ label: "新規・更新・業種追加の申請手数料", amountYen: null, note: "額は手引き本体で確認する。申請が受け付けられなかった・不許可でも還付されない" }],
    payment:
      "窓口でキャッシュレス（クレジットカード・電子マネー・コード決済・デビットカード）。持っていない場合は窓口で納付書を受け取り金融機関で払う。収入証紙は令和6年3月末で使えない。",
    steps: [
      "原則として窓口へ持参する（電子申請を除く）。新規・業種追加は審査に時間がかかるので受付終了より早めに行く",
      "電子申請（JCIP、令和5年1月10日〜）で出せるのは許可申請書・変更届（決算報告を含む）・廃業届。許可の承継の認可申請は電子申請できない",
      "許可後は決算後4か月以内に変更届（決算報告）を出す",
      "許可証明（確認）願は「埼玉県電子申請・届出サービス」（gBizIDプライム。代理申請不可）",
    ],
    unverified: ["申請手数料の額（手引き本体の手数料の表で確認）"],
    sources: [
      { title: "埼玉県 建設業許可申請の手引き はじめに", url: "https://www.pref.saitama.lg.jp/documents/44992/002_hajimeni_202504.pdf" },
      { title: "埼玉県 建設業許可等申請窓口における手数料収納方法の変更", url: "https://www.pref.saitama.lg.jp/a1002/kensetugyo/cashless.html" },
      { title: "埼玉県 建設業許可の電子申請", url: "https://www.pref.saitama.lg.jp/a1002/kensetugyo/denshi.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  "keiei-jiko-shinsa": {
    licenseCategory: "keiei-jiko-shinsa",
    procedureName: "経営事項審査（経営規模等評価）",
    authority: "埼玉県知事（知事許可業者の場合）",
    windows: [
      {
        name: "埼玉県 県土整備部 建設管理課 審査・指導監督担当",
        address: "〒330-9301 さいたま市浦和区高砂3-15-1",
        tel: "048-830-5183（FAX 048-830-4867）",
      },
    ],
    fees: [{ label: "経営規模等評価・総合評定値の手数料", amountYen: null, note: "申請業種数で決まる。支払後は業種数を変えられない" }],
    payment:
      "郵送申請は①埼玉県電子申請・届出サービスで電子納付（Pay-easy・クレジット・コード決済）②窓口でキャッシュレス③納付書を金融機関で払い控えをFAX、のどれか。JCIPで申請した場合はJCIPで電子決済。収入証紙は使えない。",
    steps: [
      "受付は郵送と電子申請（JCIP）だけ。対面審査はしない。確認書類は写しを出す",
      "郵送の場合は「埼玉県経営事項審査スマート予約システム」で審査日を予約する（予約日の60日前の13時から）",
      "申請書は信書のため宅配便では送れない",
    ],
    unverified: ["手数料の額（申請業種数による）"],
    sources: [
      { title: "埼玉県 経営事項審査手数料の納付方法", url: "https://www.pref.saitama.lg.jp/a1002/keishin/02_tesuuryou.html" },
      { title: "埼玉県 経営事項審査の受付・予約", url: "https://www.pref.saitama.lg.jp/a1002/keishin/05_uketukeyoyaku.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  "inshokuten-eigyo": {
    licenseCategory: "inshokuten-eigyo",
    procedureName: "飲食店営業許可（食品衛生法）",
    authority: "川越市保健所長（川越市は中核市で、県の保健所ではなく川越市保健所が担当）",
    windows: [
      {
        name: "川越市保健所 保健医療部 食品・環境衛生課 食品衛生担当",
        address: "〒350-1104 川越市小ケ谷817番地1",
        tel: "049-227-5103",
        hours: "平日 8:45〜16:30",
      },
    ],
    fees: [
      { label: "飲食店営業（新規）", amountYen: KAWAGOE_SHOKUHIN_FEES.飲食店営業.shinki },
      { label: "飲食店営業（継続）", amountYen: KAWAGOE_SHOKUHIN_FEES.飲食店営業.keizoku },
    ],
    payment: "申請のときに保健所で納める（払い方は保健所で確認する）。",
    steps: [
      "工事の前に設計図面等を持って保健所へ事前相談する（施設基準は埼玉県の食品衛生法施行条例）",
      "営業施設ごとに食品衛生責任者を置く",
      "営業開始の約2週間前までに申請書・図面・付近の案内図・食品衛生責任者の資格証明を出し、施設調査の日を決める",
      "施設調査に合格してから営業できる。営業許可書は再交付できない",
      "カラオケを置く場合は環境対策課 騒音・管理担当の深夜営業騒音指導を受ける",
    ],
    unverified: ["手数料の払い方（現金かキャッシュレスか）"],
    sources: [
      { title: "川越市 新たに食品営業を始める方", url: "https://www.city.kawagoe.saitama.jp/sangyo/b-shokuhin/1012381/1012386.html" },
      { title: "川越市 許可業種と手数料", url: "https://www.city.kawagoe.saitama.jp/sangyo/b-shokuhin/1012381/1012389.html" },
      { title: "埼玉県 食品営業に関する許可・届出", url: "https://www.pref.saitama.lg.jp/a0708/eigyokyoka/index.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  sanpai: {
    licenseCategory: "sanpai",
    procedureName: "産業廃棄物収集運搬業許可",
    authority:
      "積替え保管なしの収集運搬業は、埼玉県知事・さいたま市長・越谷市長・川口市長の許可を持つか申請予定なら川越市には申請できない（埼玉県へ）。川越市内で積替え保管・処分をする場合は川越市長",
    windows: [SANPAI_SAITAMA_WINDOW, SANPAI_KAWAGOE_WINDOW],
    fees: [
      { label: "川越市 収集運搬業（新規）", amountYen: KAWAGOE_SANPAI_FEES.収集運搬業.shinki },
      { label: "川越市 収集運搬業（更新）", amountYen: KAWAGOE_SANPAI_FEES.収集運搬業.koushin },
      { label: "川越市 収集運搬業（変更）", amountYen: KAWAGOE_SANPAI_FEES.収集運搬業.henkou },
      { label: "埼玉県に申請する場合の手数料", amountYen: null, note: "県の手引きで確認する" },
    ],
    payment: "川越市は申請が受理される段階で産業廃棄物指導課の窓口で現金。埼玉県は県の手引きで確認する。",
    steps: [
      "どちらに申請するかを先に決める（resolveKawagoeSanpaiAuthority で判定できる）",
      "川越市に申請する場合: 予約制。窓口へ持参（郵送不可）。書類は左側に2穴を開けてひも綴じ",
      "川越市で積替え保管を含む許可をとる場合: 申請の前に「川越市廃棄物処理施設設置等紛争の予防及び調整条例」の手続きが要る",
      "許可は5年（優良認定は7年）。川越市は許可期限の2か月前から更新申請を受け付ける",
    ],
    unverified: ["埼玉県に申請する場合の手数料・受付方法"],
    sources: [
      { title: "川越市 産業廃棄物処理業 許可申請等の手引き（令和8年2月）", url: "https://www.city.kawagoe.saitama.jp/_res/projects/default_project/_page_/001/012/269/tebiki-0802.pdf" },
      { title: "埼玉県 産業廃棄物処理業の許可等窓口", url: "https://www.pref.saitama.lg.jp/a0506/sanpai-madoguchi.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  minpaku: {
    licenseCategory: "minpaku",
    procedureName: "住宅宿泊事業（民泊）の届出",
    authority: "埼玉県知事（県内で事務が移譲されているのは川口市だけで、川越市は県が届出先）",
    windows: [
      {
        name: "埼玉県 産業労働部 観光課",
        address: "〒330-9301 さいたま市浦和区高砂3-15-1",
        tel: "048-830-3959",
      },
    ],
    fees: [],
    payment: "届出の手数料の記載なし。",
    steps: [
      "全国共通の「民泊制度運営システム」で電子で届け出るのが原則",
      "埼玉県は住宅宿泊事業の実施を制限する条例を定めていない（県のページの掲載日時点）。川越市は保健所設置市なので、市の担当部署にも確認する",
      "令和8年7月1日から、法人の登記事項証明書の添付を省略できる",
    ],
    unverified: ["川越市独自の指導・要綱の有無"],
    sources: [
      { title: "埼玉県 住宅宿泊事業法に関する事務の移譲について", url: "https://www.pref.saitama.lg.jp/a0806/minpaku/jutaku-shukuhaku08.html" },
      { title: "埼玉県 住宅宿泊事業（民泊）について", url: "https://www.pref.saitama.lg.jp/a0806/minpaku/jutaku-shukuhaku00.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  "nouchi-tenyo": {
    licenseCategory: "nouchi-tenyo",
    procedureName: "農地転用許可（農地法4条・5条）",
    authority:
      "4ha以下は埼玉県知事（川越市は権限移譲市町村・指定市町村に入っていない）。4ha超は農林水産大臣",
    windows: [
      { name: "川越市農業委員会（申請の窓口）" },
      { name: "埼玉県 川越農林振興センター（県の担当）", address: "川越市新宿町1-17-17 ウェスタ川越公共施設棟5階", tel: "049-242-1807" },
    ],
    fees: [],
    payment: "手数料の記載なし。",
    steps: ["申請書は川越市農業委員会に出す（許可は県知事）", "締切日と審議の日程は農業委員会で確認する"],
    unverified: ["川越市農業委員会の締切日・住所・電話", "川越市独自の添付書類"],
    sources: [{ title: "埼玉県 農地転用許可制度の概要", url: "https://www.pref.saitama.lg.jp/a0901/nouten.html" }],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  kobutsu: {
    licenseCategory: "kobutsu",
    procedureName: "古物商許可",
    authority: "埼玉県公安委員会",
    windows: [
      { name: "主たる営業所の所在地を管轄する警察署（生活安全課）" },
      { name: "埼玉県警察本部 生活安全部 保安課（問い合わせ）", address: "〒330-8533 さいたま市浦和区高砂3-15-1", tel: "048-832-0110" },
    ],
    fees: [{ label: "許可申請手数料", amountYen: null, note: "県警の公式ページに記載なし。警察署で確認する" }],
    payment: "警察署で確認する。",
    steps: [
      "県内に営業所が2つ以上あれば、1つを主たる営業所と決め、その所在地の警察署へ出す",
      "申請書・略歴書・誓約書は県警のダウンロードページから入手する（令和2年4月1日改正の様式）",
    ],
    unverified: ["手数料の額と払い方", "予約の要否", "川越市内の営業所を管轄する警察署（県警の警察署一覧で確認）"],
    sources: [
      { title: "埼玉県警察 古物営業に関する申請手続き", url: "https://www.police.pref.saitama.lg.jp/c0050/shinse/kobutsu.html" },
      { title: "埼玉県警察 古物 申請書ダウンロード", url: "https://www.police.pref.saitama.lg.jp/c0050/shinse/download-kobutu.html" },
      { title: "埼玉県公安委員会 古物商に関する事項", url: "https://www.pref.saitama.lg.jp/kouaniinkai/kobutu/kobutu.html" },
    ],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  gijinkoku: {
    licenseCategory: "gijinkoku",
    procedureName: "在留資格「技術・人文知識・国際業務」",
    authority: "出入国在留管理庁（国）",
    windows: [
      {
        name: "東京出入国在留管理局 さいたま出張所",
        address: "〒338-0002 さいたま市中央区下落合5-12-1 さいたま第2法務総合庁舎1階",
        tel: "048-851-9671",
        hours: "9:00〜15:00（土日・休日を除く）",
      },
    ],
    fees: [],
    payment: "国の手続き（地域による違いはない）。",
    steps: ["在留関係の申請は、原則として申請人の住所地を管轄する局・出張所で行う", "一部の在留資格を扱わない出張所があるので、事前に確認する"],
    unverified: ["受付時間（ページに短縮中との記載があり、古い可能性がある）"],
    sources: [{ title: "出入国在留管理庁 東京出入国在留管理局", url: "https://www.moj.go.jp/isa/about/region/tokyo/index.html" }],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
  "tokutei-ginou": {
    licenseCategory: "tokutei-ginou",
    procedureName: "在留資格「特定技能1号」",
    authority: "出入国在留管理庁（国）",
    windows: [
      {
        name: "東京出入国在留管理局 さいたま出張所",
        address: "〒338-0002 さいたま市中央区下落合5-12-1 さいたま第2法務総合庁舎1階",
        tel: "048-851-9671",
        hours: "9:00〜15:00（土日・休日を除く）",
      },
    ],
    fees: [],
    payment: "国の手続き（地域による違いはない）。",
    steps: ["在留関係の申請は、原則として申請人の住所地を管轄する局・出張所で行う", "一部の在留資格を扱わない出張所があるので、事前に確認する"],
    unverified: ["受付時間（ページに短縮中との記載があり、古い可能性がある）"],
    sources: [{ title: "出入国在留管理庁 東京出入国在留管理局", url: "https://www.moj.go.jp/isa/about/region/tokyo/index.html" }],
    checkedOn: KAWAGOE_CHECKED_ON,
  },
});
