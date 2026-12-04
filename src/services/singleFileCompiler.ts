import { TravelGuideData, FlightItem } from '../types/guide';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasText(val?: string | null): boolean {
  return Boolean(val && String(val).trim() !== '');
}

function renderStaticSpan(
  path: string,
  value: string | undefined,
  placeholder: string,
  extraClass = ''
): string {
  const rawVal = value ? String(value) : '';
  const isDef = !rawVal || rawVal.trim() === '';
  // 靜態檢視模式（初始非編輯狀態）：未填寫時隱藏所有範例提示文字
  if (isDef) return '';
  return `<span class="scheme-c ${extraClass}" contenteditable="false" data-path="${path}" data-placeholder="${escapeHtml(
    placeholder
  )}" onfocus="onSchemeCFocus(this)" onblur="onSchemeCBlur(this)">${escapeHtml(rawVal)}</span>`;
}

function buildStaticBodyHtml(STATE: TravelGuideData): string {
  let html = '';
  const heroCover =
    (STATE.coverUrl && STATE.coverUrl.trim()) ||
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=720&q=80';
  const heroBgStyle = ` style="background-image: linear-gradient(90deg, rgba(2,6,23,0.86) 0%, rgba(15,23,42,0.68) 55%, rgba(15,23,42,0.38) 100%), url('${escapeHtml(
    heroCover
  )}'); background-size: cover; background-position: center;"`;
  html += `<header class="hero print-break-inside-avoid"${heroBgStyle}>`;
  html += '<div class="hero-badge">✈️ TRAVEL HANDBOOK · OFFLINE READY</div>';
  if (hasText(STATE.guideTitle)) {
    html +=
      '<h1>' +
      renderStaticSpan('guideTitle', STATE.guideTitle, '大標題：例 2026 東京深秋之旅') +
      '</h1>';
  }
  if (hasText(STATE.guideSubtitle)) {
    html +=
      '<div class="hero-sub">' +
      renderStaticSpan('guideSubtitle', STATE.guideSubtitle, '副標題：例 5天4夜自由行手冊') +
      '</div>';
  }
  if (hasText(STATE.companions)) {
    html +=
      '<div style="font-size:14px;color:#fef3c7;margin-bottom:12px;">👥 旅行夥伴：' +
      renderStaticSpan('companions', STATE.companions, '同行夥伴名單') +
      '</div>';
  }
  if (hasText(STATE.guideSummary)) {
    html +=
      '<div class="hero-summary">' +
      renderStaticSpan('guideSummary', STATE.guideSummary, '行程重點摘要說明') +
      '</div>';
  }
  html += '</header>';

  // Flights
  const flightsList: FlightItem[] =
    STATE.flights && STATE.flights.length > 0
      ? STATE.flights
      : [
          {
            id: 'f-in',
            type: '去程航班',
            flightNo: STATE.flightInNo,
            time: STATE.flightInTime,
            dep: STATE.flightInDep,
            arr: STATE.flightInArr,
          },
          {
            id: 'f-out',
            type: '回程航班',
            flightNo: STATE.flightOutNo,
            time: STATE.flightOutTime,
            dep: STATE.flightOutDep,
            arr: STATE.flightOutArr,
          },
        ];

  const isDomestic = STATE.tripType === 'domestic';
  const visibleFlights = flightsList
    .map((fl, fIdx) => ({ fl, fIdx }))
    .filter(({ fl }) => hasText(fl.flightNo) || hasText(fl.time) || hasText(fl.dep) || hasText(fl.arr));

  if (visibleFlights.length > 0) {
    const secTitle = isDomestic
      ? `🚆 1. 往返交通資訊 (Transport · ${visibleFlights.length} 段)`
      : `🛫 1. 航班資訊 (Flights · ${visibleFlights.length} 段)`;
    html +=
      `<details open class="section-card" id="sec-flight"><summary><span>${secTitle}</span><span class="chev">▾</span></summary><div class="section-body grid-2">`;
    visibleFlights.forEach(({ fl, fIdx }) => {
      const basePath = `flights.${fIdx}`;
      const isReturn =
        fl.direction === 'inbound' ||
        (!fl.direction && ((fl.type || '').includes('回') || fIdx % 2 === 1));
      const fallbackType = isDomestic
        ? isReturn
          ? '回程交通'
          : '去程交通'
        : isReturn
          ? '回程航班'
          : '去程航班';
      const depOk = hasText(fl.dep);
      const arrOk = hasText(fl.arr);
      html +=
        '<div class="subcard"><div><span class="badge">' +
        escapeHtml((fl.type || '').trim() || fallbackType) +
        '</span>';
      if (hasText(fl.flightNo)) {
        html +=
          '<strong>' +
          renderStaticSpan(basePath + '.flightNo', fl.flightNo, isDomestic ? '交通方式 / 車次' : '班機代碼') +
          '</strong>';
      }
      html += '</div>';
      if (hasText(fl.time)) {
        html +=
          '<div style="margin-top:8px;font-size:15px;font-weight:600;color:#292524;">🕒 時間：' +
          renderStaticSpan(basePath + '.time', fl.time, 'YYYY/MM/DD HH:mm') +
          '</div>';
      }
      if (depOk || arrOk) {
        html += '<div style="font-size:15px;font-weight:600;color:#1c1917;margin-top:6px;">';
        if (depOk) {
          html += (isDomestic ? '📍 ' : '🛫 ') + renderStaticSpan(basePath + '.dep', fl.dep, isDomestic ? '出發地' : '出發機場');
        }
        if (depOk && arrOk) {
          html += ' → ';
        }
        if (arrOk) {
          html += (isDomestic ? '🏁 ' : '🛬 ') + renderStaticSpan(basePath + '.arr', fl.arr, isDomestic ? '目的地' : '抵達機場');
        }
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div></details>';
  }

  // Hotels
  const visibleHotels = (STATE.hotels || [])
    .map((h, idx) => ({ h, idx }))
    .filter(
      ({ h }) =>
        hasText(h.name) ||
        hasText(h.engName) ||
        hasText(h.checkIn) ||
        hasText(h.checkOut) ||
        hasText(h.address) ||
        hasText(h.trans)
    );

  if (visibleHotels.length > 0) {
    html +=
      '<details open class="section-card" id="sec-hotels"><summary><span>🏨 2. 住宿飯店 (Hotels)</span><span class="chev">▾</span></summary><div class="section-body">';
    visibleHotels.forEach(({ h, idx }) => {
      const mapUrl = hasText(h.name)
        ? 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(h.name + ' ' + (h.address || ''))
        : '';
      html +=
        '<div class="subcard"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">';
      html += '<div>';
      if (hasText(h.name)) {
        html +=
          '<strong>' +
          renderStaticSpan('hotels.' + idx + '.name', h.name, '飯店名稱') +
          '</strong>';
      }
      if (hasText(h.engName)) {
        html +=
          ' <span style="font-size:12px;color:#78716c;">(' +
          renderStaticSpan('hotels.' + idx + '.engName', h.engName, '英文名稱') +
          ')</span>';
      }
      html += '</div>';
      if (mapUrl)
        html += '<a class="map-link" href="' + mapUrl + '" target="_blank">📍 Google Maps</a>';
      html += '</div>';
      if (hasText(h.checkIn) || hasText(h.checkOut)) {
        html += '<div style="font-size:13px;color:#57534e;margin-top:4px;">📅 ';
        if (hasText(h.checkIn)) {
          html += '入住：' + renderStaticSpan('hotels.' + idx + '.checkIn', h.checkIn, 'YYYY-MM-DD');
        }
        if (hasText(h.checkIn) && hasText(h.checkOut)) {
          html += ' ｜ ';
        }
        if (hasText(h.checkOut)) {
          html += '退房：' + renderStaticSpan('hotels.' + idx + '.checkOut', h.checkOut, 'YYYY-MM-DD');
        }
        html += '</div>';
      }
      if (hasText(h.address)) {
        html +=
          '<div style="font-size:13px;margin-top:4px;">📍 地址：' +
          renderStaticSpan('hotels.' + idx + '.address', h.address, '飯店地址') +
          '</div>';
      }
      if (hasText(h.trans)) {
        html +=
          '<div style="font-size:13px;margin-top:4px;">🚇 交通：' +
          renderStaticSpan('hotels.' + idx + '.trans', h.trans, '交通方式說明') +
          '</div>';
      }
      html += '</div>';
    });
    html += '</div></details>';
  }

  // Days
  html +=
    '<details open class="section-card" id="sec-days"><summary><span>🗓️ 3. 每日行程 (Daily Itinerary)</span><span class="chev">▾</span></summary><div class="section-body">';
  (STATE.days || []).forEach((d, dIdx) => {
    const dayTitleHtml = hasText(d.title)
      ? renderStaticSpan('days.' + dIdx + '.title', d.title, '當日主題')
      : escapeHtml(`Day ${dIdx + 1}`);
    html +=
      '<details open class="day-details" id="sec-day-' +
      dIdx +
      '"><summary><span>' +
      dayTitleHtml +
      '</span><span class="chev">▾</span></summary><div class="section-body" style="padding:14px;">';
    (d.spots || []).forEach((s, sIdx) => {
      if (
        !hasText(s.time) &&
        !hasText(s.spot) &&
        !hasText(s.trans) &&
        !hasText(s.note) &&
        !hasText(s.routeUrl)
      ) {
        return;
      }
      const spotMap =
        s.enableMapLink && hasText(s.spot)
          ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.spot)
          : '';
      html +=
        '<div class="spot-item"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">';
      html += '<div>';
      if (hasText(s.time)) {
        html +=
          '<span class="badge">' +
          renderStaticSpan('days.' + dIdx + '.spots.' + sIdx + '.time', s.time, '09:00 - 11:00') +
          '</span>';
      }
      if (hasText(s.spot)) {
        html +=
          '<strong>' +
          renderStaticSpan('days.' + dIdx + '.spots.' + sIdx + '.spot', s.spot, '景點名稱') +
          '</strong>';
      }
      html += '</div><div style="display:flex;gap:8px;align-items:center;">';
      if (spotMap)
        html += '<a class="map-link" href="' + spotMap + '" target="_blank">🗺️ 景點地圖</a>';
      if (hasText(s.routeUrl))
        html +=
          '<a class="map-link" href="' +
          escapeHtml(s.routeUrl) +
          '" target="_blank">🧭 導航路線</a>';
      html += '</div></div>';
      if (hasText(s.trans)) {
        html +=
          '<div style="font-size:13px;margin-top:6px;">🚇 交通：' +
          renderStaticSpan(
            'days.' + dIdx + '.spots.' + sIdx + '.trans',
            s.trans,
            '交通與乘車資訊'
          ) +
          '</div>';
      }
      if (hasText(s.note)) {
        html +=
          '<div style="font-size:13px;color:#57534e;margin-top:4px;">💡 備註：' +
          renderStaticSpan(
            'days.' + dIdx + '.spots.' + sIdx + '.note',
            s.note,
            '行程備註與提醒'
          ) +
          '</div>';
      }
      html += '</div>';
    });
    html += '</div></details>';
  });
  html += '</div></details>';

  // Shopping
  const visibleShopping = (STATE.shopping || [])
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => hasText(item.cat) || hasText(item.desc));

  if (visibleShopping.length > 0) {
    html +=
      '<details open class="section-card" id="sec-shop"><summary><span>🛍️ 4. 必買伴手禮與採買清單 (Shopping)</span><span class="chev">▾</span></summary><div class="section-body">';
    html +=
      '<table class="shop-table"><thead><tr><th style="width:38%">採買品項 / 類別</th><th>建議購買地點與退稅提醒</th></tr></thead><tbody>';
    visibleShopping.forEach(({ item, idx }) => {
      html +=
        '<tr><td>' +
        renderStaticSpan('shopping.' + idx + '.cat', item.cat, '品項名稱') +
        '</td><td>' +
        renderStaticSpan('shopping.' + idx + '.desc', item.desc, '購買地點與退稅說明') +
        '</td></tr>';
    });
    html += '</tbody></table></div></details>';
  }

  // Coupons & Docs
  const visibleCoupons = (STATE.coupons || [])
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => hasText(c.title) || hasText(c.desc) || hasText(c.url));
  const visibleDocs = (STATE.docs || [])
    .map((doc, idx) => ({ doc, idx }))
    .filter(({ doc }) => hasText(doc.title) || hasText(doc.note) || hasText(doc.linkUrl));

  if (visibleCoupons.length > 0 || visibleDocs.length > 0) {
    html +=
      '<details open class="section-card" id="sec-extras"><summary><span>🎟️ 5. 優惠券與重要憑證檔案 (Coupons & Docs)</span><span class="chev">▾</span></summary><div class="section-body grid-2">';
    visibleCoupons.forEach(({ c, idx }) => {
      html += '<div class="subcard"><span class="badge">優惠券</span>';
      if (hasText(c.title)) {
        html +=
          '<strong>' +
          renderStaticSpan('coupons.' + idx + '.title', c.title, '優惠券名稱') +
          '</strong>';
      }
      if (hasText(c.desc)) {
        html +=
          '<div style="font-size:13px;margin-top:6px;white-space:pre-line;">' +
          renderStaticSpan('coupons.' + idx + '.desc', c.desc, '使用限制說明') +
          '</div>';
      }
      if (hasText(c.url))
        html +=
          '<div style="margin-top:6px;"><a class="map-link" href="' +
          escapeHtml(c.url) +
          '" target="_blank">🔗 開啟優惠券條碼</a></div>';
      html += '</div>';
    });
    visibleDocs.forEach(({ doc, idx }) => {
      html += '<div class="subcard"><span class="badge">憑證文件</span>';
      if (hasText(doc.title)) {
        html +=
          '<strong>' +
          renderStaticSpan('docs.' + idx + '.title', doc.title, '憑證名稱') +
          '</strong>';
      }
      if (hasText(doc.note)) {
        html +=
          '<div style="font-size:13px;margin-top:6px;">' +
          renderStaticSpan('docs.' + idx + '.note', doc.note, '憑證備註') +
          '</div>';
      }
      if (hasText(doc.linkUrl))
        html +=
          '<div style="margin-top:6px;"><a class="map-link" href="' +
          escapeHtml(doc.linkUrl) +
          '" target="_blank">📄 開啟雲端憑證</a></div>';
      html += '</div>';
    });
    html += '</div></details>';
  }

  // 7. General Note
  if (hasText(STATE.generalNote)) {
    html +=
      '<details open class="section-card" id="sec-notes"><summary><span>📝 6. 備註 (Notes)</span><span class="chev">▾</span></summary><div class="section-body">';
    html +=
      '<div class="subcard" style="white-space:pre-line;font-size:14px;">' +
      renderStaticSpan('generalNote', STATE.generalNote, '旅程備註與提醒事項') +
      '</div>';
    html += '</div></details>';
  }

  return html;
}

export const compileToSingleHtml = (data: TravelGuideData): string => {
  const currentBuildTime = new Date().toISOString();
  const normalizedData: TravelGuideData = {
    ...data,
    flights:
      data.flights && data.flights.length > 0
        ? data.flights
        : [
            {
              id: 'f-in',
              type: '去程航班',
              flightNo: data.flightInNo || '',
              time: data.flightInTime || '',
              dep: data.flightInDep || '',
              arr: data.flightInArr || '',
            },
            {
              id: 'f-out',
              type: '回程航班',
              flightNo: data.flightOutNo || '',
              time: data.flightOutTime || '',
              dep: data.flightOutDep || '',
              arr: data.flightOutArr || '',
            },
          ],
  };

  const safeJson = JSON.stringify(normalizedData).replace(/</g, '\\u003c');
  const preRenderedHtml = buildStaticBodyHtml(normalizedData);

  return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${escapeHtml(normalizedData.guideTitle || '旅遊手冊')}</title>
  <style>
    :root {
      --bg: #fafaf9;
      --card: #ffffff;
      --text: #1c1917;
      --muted: #78716c;
      --placeholder: #9ca3af;
      --accent: #b45309;
      --accent-soft: #fef3c7;
      --border: #e7e5e4;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding-bottom: 96px;
    }
    .container { max-width: 880px; margin: 0 auto; padding: 24px 16px; }
    .hero {
      background: linear-gradient(135deg, #1c1917 0%, #44403c 60%, #78350f 100%);
      color: #fff;
      border-radius: 20px;
      padding: 32px 28px;
      margin-bottom: 24px;
      box-shadow: 0 12px 30px -10px rgba(28, 25, 23, 0.35);
      position: relative;
      overflow: hidden;
    }
    .hero-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      background: rgba(255,255,255,0.14);
      padding: 4px 12px;
      border-radius: 999px;
      margin-bottom: 12px;
    }
    .hero h1 {
      font-size: 28px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .hero-sub { font-size: 16px; color: #fde68a; margin-bottom: 14px; }
    .hero-summary {
      font-size: 14px;
      color: #e7e5e4;
      background: rgba(255,255,255,0.08);
      padding: 12px 16px;
      border-radius: 12px;
      border-left: 3px solid #f59e0b;
      white-space: pre-line;
    }
    details.section-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      margin-bottom: 16px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.03);
      overflow: hidden;
    }
    details.section-card > summary {
      list-style: none;
      cursor: pointer;
      padding: 16px 20px;
      font-weight: 700;
      font-size: 17px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      user-select: none;
      background: #fff;
    }
    details.section-card[open] > summary {
      border-bottom: 1px solid var(--border);
      background: #fafaf9;
    }
    details.section-card > summary::-webkit-details-marker { display: none; }
    .section-body { padding: 18px 20px; }
    .day-details {
      border: 1px solid var(--border);
      border-radius: 12px;
      margin-bottom: 12px;
      background: #fff;
    }
    .day-details > summary {
      list-style: none;
      cursor: pointer;
      padding: 13px 16px;
      font-weight: 600;
      color: #92400e;
      background: #fffbeb;
      border-radius: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .day-details[open] > summary {
      border-bottom: 1px solid #fde68a;
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
    }
    .day-details > summary::-webkit-details-marker { display: none; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
    .subcard {
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      background: #fafaf9;
      margin-bottom: 10px;
    }
    .spot-item {
      border-left: 3px solid #d97706;
      padding: 12px 14px;
      background: #fafaf9;
      border-radius: 0 12px 12px 0;
      margin-bottom: 10px;
    }
    .badge {
      display: inline-block;
      font-size: 14px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 6px;
      background: #fef3c7;
      color: #92400e;
      margin-right: 8px;
    }
    a.map-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #b45309;
      font-weight: 600;
      text-decoration: none;
      font-size: 13px;
    }
    a.map-link:hover { text-decoration: underline; }
    table.shop-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    table.shop-table th, table.shop-table td {
      border: 1px solid var(--border);
      padding: 10px 12px;
      text-align: left;
      vertical-align: top;
    }
    table.shop-table th { background: #f5f5f4; font-weight: 600; }
    .scheme-c {
      transition: all 0.15s;
      border-radius: 4px;
      padding: 1px 4px;
      white-space: pre-line;
    }
    .scheme-c.is-placeholder { color: var(--placeholder) !important; font-style: italic; }
    body.edit-mode .scheme-c {
      outline: 1px dashed rgba(217, 119, 6, 0.65);
      background: rgba(254, 243, 199, 0.25);
      cursor: text;
    }
    .fab-bar {
      position: fixed;
      bottom: 18px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(28, 25, 23, 0.94);
      backdrop-filter: blur(8px);
      color: #fff;
      padding: 8px 14px;
      border-radius: 999px;
      display: flex;
      gap: 8px;
      align-items: center;
      box-shadow: 0 10px 25px rgba(0,0,0,0.25);
      z-index: 999;
    }
    .fab-btn {
      background: rgba(255,255,255,0.12);
      color: #fff;
      border: none;
      padding: 7px 13px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .fab-btn.active { background: #d97706; }
    @media print {
      @page { size: A4 portrait; margin: 12mm; }
      body { background: #fff !important; padding-bottom: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      .no-print, .fab-bar { display: none !important; }
      .section-card, .day-details {
        overflow: visible !important;
        break-inside: auto !important;
        page-break-inside: auto !important;
      }
      .subcard, .spot-item, tr {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      .scheme-c { outline: none !important; background: transparent !important; }
    }
  </style>
</head>
<body>
  <div class="container" id="guide-app-root">${preRenderedHtml}</div>

  <div class="fab-bar no-print">
    <button class="fab-btn" id="btn-toggle-edit" onclick="toggleEditMode()">✏️ 行內編輯: 關閉</button>
    <button class="fab-btn" onclick="toggleAllDetails(true)">📂 全部展開</button>
    <button class="fab-btn" onclick="toggleAllDetails(false)">📁 全部收合</button>
    <button class="fab-btn" onclick="handlePrint()">🖨️ 列印 / 匯出 PDF</button>
  </div>

  <script>
    let STATE = ${safeJson};
    const LOCAL_BUILD_TIME = "${currentBuildTime}";
    let isEditMode = false;

    function esc(str) {
      return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function hasVal(v) {
      return Boolean(v && String(v).trim() !== '');
    }

    function renderSpan(path, value, placeholder, extraClass) {
      extraClass = extraClass || '';
      const isDef = !value || String(value).trim() === '';
      // 檢視模式下未填寫時完全隱藏範例提示；開啟「行內編輯」時才顯示可點擊提示
      if (!isEditMode && isDef) return '';
      const disp = isDef ? '(' + placeholder + ')' : value;
      return '<span class="scheme-c ' + (isDef ? 'is-placeholder ' : '') + extraClass + '" ' +
        'contenteditable="' + (isEditMode ? 'true' : 'false') + '" ' +
        'data-path="' + path + '" data-placeholder="' + esc(placeholder) + '" ' +
        'onfocus="onSchemeCFocus(this)" onblur="onSchemeCBlur(this)">' + esc(disp) + '</span>';
    }

    function onSchemeCFocus(el) {
      if (!isEditMode) return;
      const ph = '(' + el.getAttribute('data-placeholder') + ')';
      if ((el.innerText || el.textContent || '').trim() === ph) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    function onSchemeCBlur(el) {
      const ph = el.getAttribute('data-placeholder');
      const raw = (el.innerText || el.textContent || '').replace(/\\r\\n/g, '\\n').trim();
      const val = (!raw || raw === '(' + ph + ')') ? '' : raw;
      const path = el.getAttribute('data-path');
      setByPath(STATE, path, val);
      persistAndSync();
      renderApp();
    }

    function setByPath(obj, path, value) {
      const parts = path.split('.');
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]]) cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
    }

    function renderApp() {
      const root = document.getElementById('guide-app-root');
      const existingDetails = Array.from(document.querySelectorAll('details[id]'));
      const openIds = existingDetails.length > 0
        ? existingDetails.filter(d => d.open).map(d => d.id)
        : null;

      let html = '';
      const heroCover = (STATE.coverUrl && STATE.coverUrl.trim()) || 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=720&q=80';
      const heroBgStyle = ' style="background-image: linear-gradient(90deg, rgba(2,6,23,0.86) 0%, rgba(15,23,42,0.68) 55%, rgba(15,23,42,0.38) 100%), url(\\'' + esc(heroCover) + '\\'); background-size: cover; background-position: center;"';
      html += '<header class="hero print-break-inside-avoid"' + heroBgStyle + '>';
      html += '<div class="hero-badge">✈️ TRAVEL HANDBOOK · OFFLINE READY</div>';
      if (hasVal(STATE.guideTitle) || isEditMode) {
        html += '<h1>' + renderSpan('guideTitle', STATE.guideTitle, '大標題：例 2026 東京深秋之旅') + '</h1>';
      }
      if (hasVal(STATE.guideSubtitle) || isEditMode) {
        html += '<div class="hero-sub">' + renderSpan('guideSubtitle', STATE.guideSubtitle, '副標題：例 5天4夜自由行手冊') + '</div>';
      }
      if (hasVal(STATE.companions) || isEditMode) {
        html += '<div style="font-size:14px;color:#fef3c7;margin-bottom:12px;">👥 旅行夥伴：' + renderSpan('companions', STATE.companions || '', '同行夥伴名單') + '</div>';
      }
      if (hasVal(STATE.guideSummary) || isEditMode) {
        html += '<div class="hero-summary">' + renderSpan('guideSummary', STATE.guideSummary, '行程重點摘要說明') + '</div>';
      }
      html += '</header>';

      // Flights / Domestic Transport
      const isDom = STATE.tripType === 'domestic';
      const flightsList = (STATE.flights && STATE.flights.length) ? STATE.flights : [
        { type: isDom ? '去程交通' : '去程航班', flightNo: STATE.flightInNo, time: STATE.flightInTime, dep: STATE.flightInDep, arr: STATE.flightInArr },
        { type: isDom ? '回程交通' : '回程航班', flightNo: STATE.flightOutNo, time: STATE.flightOutTime, dep: STATE.flightOutDep, arr: STATE.flightOutArr }
      ];
      const visibleFlights = flightsList
        .map((fl, fIdx) => ({ fl, fIdx }))
        .filter(({ fl }) => isEditMode || hasVal(fl.flightNo) || hasVal(fl.time) || hasVal(fl.dep) || hasVal(fl.arr));

      if (visibleFlights.length > 0 || isEditMode) {
        const flightSecLabel = isDom
          ? '🚆 1. 往返交通資訊 (Transport · ' + visibleFlights.length + ' 段)'
          : '🛫 1. 航班資訊 (Flights · ' + visibleFlights.length + ' 段)';
        html += '<details open class="section-card" id="sec-flight"><summary><span>' + flightSecLabel + '</span><span class="chev">▾</span></summary><div class="section-body grid-2">';
        visibleFlights.forEach(({ fl, fIdx }) => {
          const basePath = 'flights.' + fIdx;
          const isRet = fl.direction === 'inbound' || (!fl.direction && ((fl.type || '').indexOf('回') !== -1 || fIdx % 2 === 1));
          const fallbackType = isDom ? (isRet ? '回程交通' : '去程交通') : (isRet ? '回程航班' : '去程航班');
          const depOk = hasVal(fl.dep);
          const arrOk = hasVal(fl.arr);
          html += '<div class="subcard"><div><span class="badge">' + (isEditMode ? renderSpan(basePath + '.type', fl.type, fallbackType) : esc((fl.type || '').trim() || fallbackType)) + '</span>';
          if (hasVal(fl.flightNo) || isEditMode) {
            html += '<strong>' + renderSpan(basePath + '.flightNo', fl.flightNo, isDom ? '交通方式 / 車次' : '班機代碼') + '</strong>';
          }
          html += '</div>';
          if (hasVal(fl.time) || isEditMode) {
            html += '<div style="margin-top:8px;font-size:15px;font-weight:600;color:#292524;">🕒 時間：' + renderSpan(basePath + '.time', fl.time, 'YYYY/MM/DD HH:mm') + '</div>';
          }
          if (isEditMode || depOk || arrOk) {
            html += '<div style="font-size:15px;font-weight:600;color:#1c1917;margin-top:6px;">';
            if (isEditMode || depOk) {
              html += (isDom ? '📍 ' : '🛫 ') + renderSpan(basePath + '.dep', fl.dep, isDom ? '出發地' : '出發機場');
            }
            if (isEditMode || (depOk && arrOk)) {
              html += ' → ';
            }
            if (isEditMode || arrOk) {
              html += (isDom ? '🏁 ' : '🛬 ') + renderSpan(basePath + '.arr', fl.arr, isDom ? '目的地' : '抵達機場');
            }
            html += '</div>';
          }
          html += '</div>';
        });
        html += '</div></details>';
      }

      // Hotels
      const visibleHotels = (STATE.hotels || [])
        .map((h, idx) => ({ h, idx }))
        .filter(({ h }) => isEditMode || hasVal(h.name) || hasVal(h.engName) || hasVal(h.checkIn) || hasVal(h.checkOut) || hasVal(h.address) || hasVal(h.trans));

      if (visibleHotels.length > 0 || isEditMode) {
        html += '<details open class="section-card" id="sec-hotels"><summary><span>🏨 2. 住宿飯店 (Hotels)</span><span class="chev">▾</span></summary><div class="section-body">';
        visibleHotels.forEach(({ h, idx }) => {
          const mapUrl = hasVal(h.name) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(h.name + ' ' + (h.address || '')) : '';
          html += '<div class="subcard"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">';
          html += '<div>';
          if (hasVal(h.name) || isEditMode) {
            html += '<strong>' + renderSpan('hotels.' + idx + '.name', h.name, '飯店名稱') + '</strong>';
          }
          if (hasVal(h.engName) || isEditMode) {
            html += ' <span style="font-size:12px;color:#78716c;">(' + renderSpan('hotels.' + idx + '.engName', h.engName || '', '英文名稱') + ')</span>';
          }
          html += '</div>';
          if (mapUrl) html += '<a class="map-link" href="' + mapUrl + '" target="_blank">📍 Google Maps</a>';
          html += '</div>';
          if (isEditMode || hasVal(h.checkIn) || hasVal(h.checkOut)) {
            html += '<div style="font-size:13px;color:#57534e;margin-top:4px;">📅 ';
            if (isEditMode || hasVal(h.checkIn)) {
              html += '入住：' + renderSpan('hotels.' + idx + '.checkIn', h.checkIn, 'YYYY-MM-DD');
            }
            if (isEditMode || (hasVal(h.checkIn) && hasVal(h.checkOut))) {
              html += ' ｜ ';
            }
            if (isEditMode || hasVal(h.checkOut)) {
              html += '退房：' + renderSpan('hotels.' + idx + '.checkOut', h.checkOut, 'YYYY-MM-DD');
            }
            html += '</div>';
          }
          if (isEditMode || hasVal(h.address)) {
            html += '<div style="font-size:13px;margin-top:4px;">📍 地址：' + renderSpan('hotels.' + idx + '.address', h.address, '飯店地址') + '</div>';
          }
          if (isEditMode || hasVal(h.trans)) {
            html += '<div style="font-size:13px;margin-top:4px;">🚇 交通：' + renderSpan('hotels.' + idx + '.trans', h.trans, '交通方式說明') + '</div>';
          }
          html += '</div>';
        });
        html += '</div></details>';
      }

      // Days
      html += '<details open class="section-card" id="sec-days"><summary><span>🗓️ 3. 每日行程 (Daily Itinerary)</span><span class="chev">▾</span></summary><div class="section-body">';
      (STATE.days || []).forEach((d, dIdx) => {
        const dayHeading = isEditMode
          ? renderSpan('days.' + dIdx + '.title', d.title, '當日主題')
          : (hasVal(d.title) ? renderSpan('days.' + dIdx + '.title', d.title, '當日主題') : esc('Day ' + (dIdx + 1)));
        html += '<details open class="day-details" id="sec-day-' + dIdx + '"><summary><span>' + dayHeading + '</span><span class="chev">▾</span></summary><div class="section-body" style="padding:14px;">';
        (d.spots || []).forEach((s, sIdx) => {
          if (!isEditMode && !hasVal(s.time) && !hasVal(s.spot) && !hasVal(s.trans) && !hasVal(s.note) && !hasVal(s.routeUrl)) {
            return;
          }
          const spotMap = (s.enableMapLink && hasVal(s.spot)) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.spot) : '';
          html += '<div class="spot-item"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">';
          html += '<div>';
          if (isEditMode || hasVal(s.time)) {
            html += '<span class="badge">' + renderSpan('days.' + dIdx + '.spots.' + sIdx + '.time', s.time, '09:00 - 11:00') + '</span>';
          }
          if (isEditMode || hasVal(s.spot)) {
            html += '<strong>' + renderSpan('days.' + dIdx + '.spots.' + sIdx + '.spot', s.spot, '景點名稱') + '</strong>';
          }
          html += '</div><div style="display:flex;gap:8px;align-items:center;">';
          if (spotMap) html += '<a class="map-link" href="' + spotMap + '" target="_blank">🗺️ 景點地圖</a>';
          if (hasVal(s.routeUrl)) html += '<a class="map-link" href="' + esc(s.routeUrl) + '" target="_blank">🧭 導航路線</a>';
          html += '</div></div>';
          if (isEditMode || hasVal(s.trans)) {
            html += '<div style="font-size:13px;margin-top:6px;">🚇 交通：' + renderSpan('days.' + dIdx + '.spots.' + sIdx + '.trans', s.trans, '交通與乘車資訊') + '</div>';
          }
          if (isEditMode || hasVal(s.note)) {
            html += '<div style="font-size:13px;color:#57534e;margin-top:4px;">💡 備註：' + renderSpan('days.' + dIdx + '.spots.' + sIdx + '.note', s.note, '行程備註與提醒') + '</div>';
          }
          html += '</div>';
        });
        html += '</div></details>';
      });
      html += '</div></details>';

      // Shopping
      const visibleShopping = (STATE.shopping || [])
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => isEditMode || hasVal(item.cat) || hasVal(item.desc));

      if (visibleShopping.length > 0 || isEditMode) {
        html += '<details open class="section-card" id="sec-shop"><summary><span>🛍️ 4. 必買伴手禮與採買清單 (Shopping)</span><span class="chev">▾</span></summary><div class="section-body">';
        html += '<table class="shop-table"><thead><tr><th style="width:38%">採買品項 / 類別</th><th>建議購買地點與退稅提醒</th></tr></thead><tbody>';
        visibleShopping.forEach(({ item, idx }) => {
          html += '<tr><td>' + renderSpan('shopping.' + idx + '.cat', item.cat, '品項名稱') + '</td><td>' + renderSpan('shopping.' + idx + '.desc', item.desc, '購買地點與退稅說明') + '</td></tr>';
        });
        html += '</tbody></table></div></details>';
      }

      // Coupons & Docs
      const visibleCoupons = (STATE.coupons || [])
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => isEditMode || hasVal(c.title) || hasVal(c.desc) || hasVal(c.url));
      const visibleDocs = (STATE.docs || [])
        .map((doc, idx) => ({ doc, idx }))
        .filter(({ doc }) => isEditMode || hasVal(doc.title) || hasVal(doc.note) || hasVal(doc.linkUrl));

      if (visibleCoupons.length > 0 || visibleDocs.length > 0 || isEditMode) {
        html += '<details open class="section-card" id="sec-extras"><summary><span>🎟️ 5. 優惠券與重要憑證檔案 (Coupons & Docs)</span><span class="chev">▾</span></summary><div class="section-body grid-2">';
        visibleCoupons.forEach(({ c, idx }) => {
          html += '<div class="subcard"><span class="badge">優惠券</span>';
          if (isEditMode || hasVal(c.title)) {
            html += '<strong>' + renderSpan('coupons.' + idx + '.title', c.title, '優惠券名稱') + '</strong>';
          }
          if (isEditMode || hasVal(c.desc)) {
            html += '<div style="font-size:13px;margin-top:6px;">' + renderSpan('coupons.' + idx + '.desc', c.desc, '使用限制說明') + '</div>';
          }
          if (hasVal(c.url)) html += '<div style="margin-top:6px;"><a class="map-link" href="' + esc(c.url) + '" target="_blank">🔗 開啟優惠券條碼</a></div>';
          html += '</div>';
        });
        visibleDocs.forEach(({ doc, idx }) => {
          html += '<div class="subcard"><span class="badge">憑證文件</span>';
          if (isEditMode || hasVal(doc.title)) {
            html += '<strong>' + renderSpan('docs.' + idx + '.title', doc.title, '憑證名稱') + '</strong>';
          }
          if (isEditMode || hasVal(doc.note)) {
            html += '<div style="font-size:13px;margin-top:6px;">' + renderSpan('docs.' + idx + '.note', doc.note, '憑證備註') + '</div>';
          }
          if (hasVal(doc.linkUrl)) html += '<div style="margin-top:6px;"><a class="map-link" href="' + esc(doc.linkUrl) + '" target="_blank">📄 開啟雲端憑證</a></div>';
          html += '</div>';
        });
        html += '</div></details>';
      }

      // General Note
      if (hasVal(STATE.generalNote) || isEditMode) {
        html += '<details open class="section-card" id="sec-notes"><summary><span>📝 6. 備註 (Notes)</span><span class="chev">▾</span></summary><div class="section-body">';
        html += '<div class="subcard" style="white-space:pre-line;font-size:14px;">' + renderSpan('generalNote', STATE.generalNote || '', '旅程備註與提醒事項') + '</div>';
        html += '</div></details>';
      }

      root.innerHTML = html;
      if (openIds !== null) {
        document.querySelectorAll('details[id]').forEach(d => {
          d.open = openIds.includes(d.id);
        });
      }
    }

    function toggleEditMode() {
      isEditMode = !isEditMode;
      document.body.classList.toggle('edit-mode', isEditMode);
      const btn = document.getElementById('btn-toggle-edit');
      btn.textContent = isEditMode ? '✏️ 行內編輯: 開啟' : '✏️ 行內編輯: 關閉';
      btn.classList.toggle('active', isEditMode);
      renderApp();
    }

    function toggleAllDetails(open) {
      document.querySelectorAll('details').forEach(d => {
        d.open = open;
      });
    }

    function handlePrint() {
      const list = Array.from(document.querySelectorAll('details'));
      const prev = list.map(d => d.open);
      list.forEach(d => { d.open = true; d.setAttribute('open', ''); });
      window.addEventListener('afterprint', function restore() {
        list.forEach((d, i) => { d.open = prev[i]; });
        window.removeEventListener('afterprint', restore);
      }, { once: true });
      setTimeout(() => window.print(), 100);
    }

    window.addEventListener('beforeprint', () => {
      document.querySelectorAll('details').forEach(d => {
        d.open = true;
        d.setAttribute('open', '');
      });
    });

    async function persistAndSync() {
      try {
        localStorage.setItem('standalone_guide_state', JSON.stringify(STATE));
        if (!STATE.firebaseDbUrl || !STATE.firebaseRoomId) return;
        let base = STATE.firebaseDbUrl.trim();
        if (!base.endsWith('/')) base += '/';
        const endpoint = base + 'guides/' + encodeURIComponent(STATE.firebaseRoomId) + '.json';
        await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: STATE, updatedAt: new Date().toISOString() })
        });
      } catch (e) {
        console.warn('Cloud sync skipped:', e);
      }
    }

    async function initCloudSync() {
      if (!STATE.firebaseDbUrl || !STATE.firebaseRoomId) return;
      try {
        let base = STATE.firebaseDbUrl.trim();
        if (!base.endsWith('/')) base += '/';
        const endpoint = base + 'guides/' + encodeURIComponent(STATE.firebaseRoomId) + '.json';
        const res = await fetch(endpoint);
        const data = await res.json();
        const cloudTs = data && data.updatedAt ? new Date(data.updatedAt).getTime() : 0;
        const localTs = new Date(LOCAL_BUILD_TIME).getTime();
        if (data && data.state && cloudTs > localTs) {
          STATE = data.state;
          renderApp();
        } else {
          await persistAndSync();
        }
      } catch (e) {
        console.warn('Offline standalone mode:', e);
      }
    }

    renderApp();
    initCloudSync();
  <\/script>
</body>
</html>`;
};

export const downloadSingleHtml = (data: TravelGuideData): void => {
  const htmlContent = compileToSingleHtml(data);
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (data.guideTitle || 'travel-guide').replace(/[\\/:*?"<>|]/g, '_');
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // 延遲 60 秒才釋放 Blob URL，避免瀏覽器非同步下載或直接開啟時出現空白頁
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
};
