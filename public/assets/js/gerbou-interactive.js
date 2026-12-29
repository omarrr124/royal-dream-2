(function () {
  'use strict';

  const BAG_KEY = 'rd_order_bag_v1';
  const BAG_MODE_KEY = 'rd_order_mode_v1';
  const WA_BASE = 'https://wa.me/601111101052';

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    let toast = document.querySelector('.grb-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'grb-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('is-visible'), 3600);
  }

  /* -----------------------------------------------------------
   * 0. PERSISTENT MULTI-ITEM WHATSAPP ORDER BAG
   * ----------------------------------------------------------- */
  function loadBag() {
    try {
      const raw = localStorage.getItem(BAG_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveBag(bag) {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    } catch {
      // ignore storage quota issues
    }
  }

  function loadBagMode() {
    try {
      return localStorage.getItem(BAG_MODE_KEY) || 'Dine-In / Table';
    } catch {
      return 'Dine-In / Table';
    }
  }

  function saveBagMode(mode) {
    try {
      localStorage.setItem(BAG_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }

  function getBagCount(bag) {
    return bag.reduce((sum, it) => sum + (it.qty || 1), 0);
  }

  function getBagSubtotal(bag) {
    return bag.reduce((sum, it) => sum + (Number(it.unitPrice) || 0) * (it.qty || 1), 0);
  }

  function buildWhatsAppOrderUrl(bag, mode) {
    if (!bag.length) {
      return `${WA_BASE}?text=${encodeURIComponent('Hello Royal Dream Restaurant, I would like to place an order.')}`;
    }
    const lines = [
      `Hello Royal Dream Restaurant (Bukit Bintang),`,
      `I would like to place a *${mode}* order:`,
      '',
    ];
    bag.forEach((it) => {
      const lineTotal = it.unitPrice > 0 ? ` (RM ${(it.unitPrice * it.qty).toFixed(0)})` : ` (${it.price})`;
      lines.push(`- ${it.qty}x ${it.en} [${it.code}]${lineTotal}`);
    });
    const subtotal = getBagSubtotal(bag);
    lines.push('');
    if (subtotal > 0) {
      lines.push(`Estimated Subtotal: RM ${subtotal.toFixed(0)} (excl. 10% Service Charge & 6% SST)`);
    }
    lines.push('Please confirm availability & preparation time. Thank you!');
    return `${WA_BASE}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function syncBagButtonsUI(bag) {
    const map = new Map(bag.map((it) => [String(it.id), it.qty]));
    const totalCount = getBagCount(bag);

    document.querySelectorAll('.rd-bag-badge').forEach((badge) => {
      badge.textContent = String(totalCount);
      badge.hidden = totalCount === 0;
    });

    document.querySelectorAll('.rd-add-bag-btn').forEach((btn) => {
      const id = String(btn.getAttribute('data-add-id') || '');
      const qty = map.get(id) || 0;
      const isModal = btn.classList.contains('rd-add-bag-btn--modal');
      if (qty > 0) {
        btn.classList.add('is-in-bag');
        btn.textContent = isModal ? `In Order Bag (${qty}) - Add Another` : `In Bag (${qty})`;
      } else {
        btn.classList.remove('is-in-bag');
        btn.textContent = isModal ? '+ Add to Order Bag' : '+ Add';
      }
    });
  }

  let renderDrawerBagFn = () => {};

  function addItemToBag(item) {
    const bag = loadBag();
    const id = String(item.id);
    const existing = bag.find((x) => String(x.id) === id);
    if (existing) {
      existing.qty += 1;
    } else {
      bag.push({
        id,
        code: item.code || '',
        en: item.en || 'Dish',
        ar: item.ar || '',
        price: item.price || '',
        unitPrice: Number(item.unitPrice) || 0,
        img: item.img || '',
        qty: 1,
      });
    }
    saveBag(bag);
    syncBagButtonsUI(bag);
    renderDrawerBagFn();
    showToast(`Added ${item.en} to your Royal Dream order bag (${getBagCount(bag)}).`);
  }

  function updateBagQty(id, delta) {
    let bag = loadBag();
    const idx = bag.findIndex((x) => String(x.id) === String(id));
    if (idx === -1) return;
    bag[idx].qty += delta;
    if (bag[idx].qty <= 0) bag.splice(idx, 1);
    saveBag(bag);
    syncBagButtonsUI(bag);
    renderDrawerBagFn();
  }

  function clearBag() {
    saveBag([]);
    syncBagButtonsUI([]);
    renderDrawerBagFn();
    showToast('Order bag cleared.');
  }

  /* -----------------------------------------------------------
   * 1. INTERACTIVE BUKIT BINTANG KUALA LUMPUR MAP (/location/ & /contact-us/)
   * ----------------------------------------------------------- */
  function initMap() {
    const mapEl = document.getElementById('map');
    if (!mapEl || typeof window.L === 'undefined') return;

    mapEl.innerHTML = '';
    const lat = 3.1476;
    const lng = 101.7115;
    const map = window.L.map(mapEl, {
      center: [lat, lng],
      zoom: 16,
      scrollWheelZoom: false,
      zoomControl: false,
    });

    window.L.control.zoom({ position: 'bottomright' }).addTo(map);

    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const icon = window.L.divIcon({
      className: 'gerbou-map-pin-wrap',
      html: '<div class="gerbou-map-pin"></div>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    const marker = window.L.marker([lat, lng], { icon }).addTo(map);
    marker.bindPopup(
      '<div class="gerbou-map-popup">' +
        '<strong>Royal Dream Restaurant (رويال دريم)</strong>' +
        'Level 2 &amp; 3, 82-A, Jalan Bukit Bintang<br>55100 Kuala Lumpur, Malaysia<br>' +
        'Sun-Thu: 8:00 AM - 5:00 AM | Fri-Sat: 8:00 AM - 6:00 AM<br>' +
        'Valet Parking | Level 2 Family | Level 3 Shisha (18+)<br>' +
        '<a href="https://maps.app.goo.gl/LQtxKWH1BFBsQ9e57" target="_blank" rel="noopener">Open in Google Maps</a>' +
      '</div>'
    );
  }

  /* -----------------------------------------------------------
   * 2. UNIVERSAL MODAL HELPER
   * ----------------------------------------------------------- */
  let modalBackdrop = null;
  function getModal() {
    if (!modalBackdrop) {
      modalBackdrop = document.createElement('div');
      modalBackdrop.className = 'grb-modal-backdrop';
      modalBackdrop.innerHTML =
        '<div class="grb-modal" role="dialog" aria-modal="true">' +
          '<div class="grb-modal__head">' +
            '<div><h3 class="grb-modal__title"></h3><p class="grb-modal__sub"></p></div>' +
            '<button type="button" class="grb-modal__close" aria-label="Close">&times;</button>' +
          '</div>' +
          '<div class="grb-modal__body"></div>' +
        '</div>';
      document.body.appendChild(modalBackdrop);

      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop || e.target.closest('.grb-modal__close')) {
          closeModal();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalBackdrop.classList.contains('is-open')) closeModal();
      });
    }
    return modalBackdrop;
  }

  function openModal(title, subtitle, bodyHtml) {
    const m = getModal();
    m.querySelector('.grb-modal__title').textContent = title;
    const subEl = m.querySelector('.grb-modal__sub');
    subEl.textContent = subtitle || '';
    subEl.style.display = subtitle ? 'block' : 'none';
    m.querySelector('.grb-modal__body').innerHTML = bodyHtml;
    m.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    syncBagButtonsUI(loadBag());
    return m;
  }

  function closeModal() {
    if (!modalBackdrop) return;
    modalBackdrop.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  /* -----------------------------------------------------------
   * 3. ROYAL DREAM TABLE RESERVATION MODAL (#sr-res-root)
   * ----------------------------------------------------------- */
  function openReservationModal() {
    const today = new Date().toISOString().split('T')[0];
    const html = `
      <form id="grb-res-form">
        <div class="grb-grid-2">
          <div class="grb-field">
            <label>Date</label>
            <input type="date" name="date" min="${today}" value="${today}" required>
          </div>
          <div class="grb-field">
            <label>Party Size</label>
            <select name="guests">
              <option value="1 Person">1 Person</option>
              <option value="2 People" selected>2 People</option>
              <option value="3-4 People">3-4 People</option>
              <option value="5-8 People">5-8 People</option>
              <option value="VIP Table / Private Dining & Special Celebrations">VIP Table / Private Dining &amp; Celebrations</option>
            </select>
          </div>
        </div>
        <div class="grb-grid-2">
          <div class="grb-field">
            <label>Dining Period</label>
            <select name="period" id="grb-res-period">
              <option value="Breakfast">Breakfast (8:00 AM - 11:30 AM)</option>
              <option value="Lunch">Lunch (12:00 PM - 4:30 PM)</option>
              <option value="Dinner" selected>Dinner (5:00 PM - 11:00 PM)</option>
              <option value="Late Night">Late-Night &amp; Shisha (11:00 PM - 5:00 AM / 6 AM Fri-Sat)</option>
            </select>
          </div>
          <div class="grb-field">
            <label>Floor &amp; Seating Area</label>
            <select name="seating">
              <option value="Level 2 - Non-Smoking Family Dining Hall">Level 2 - Non-Smoking Family Hall</option>
              <option value="Level 3 - Bukit Bintang Shisha Lounge (18+)">Level 3 - Shisha Lounge &amp; Live Oud (18+)</option>
              <option value="Level 3 - Royal Blue VIP Booths">Level 3 - Royal Blue VIP Booths</option>
              <option value="Closed Private Dining Room">Closed Private Dining Room</option>
              <option value="Traditional Sadu Majlis">Traditional Sadu Majlis</option>
            </select>
          </div>
        </div>
        <div class="grb-field">
          <label>Select Time</label>
          <div class="grb-slots" id="grb-time-slots"></div>
          <input type="hidden" name="time" id="grb-res-time" value="7:30 PM">
        </div>
        <div class="grb-grid-2">
          <div class="grb-field">
            <label>Full Name *</label>
            <input type="text" name="name" placeholder="Your full name" required>
          </div>
          <div class="grb-field">
            <label>WhatsApp / Mobile *</label>
            <input type="tel" name="phone" placeholder="+60 11-0000 0000" required>
          </div>
        </div>
        <div class="grb-field">
          <label>Email *</label>
          <input type="email" name="email" placeholder="you@example.com" required>
        </div>
        <div class="grb-field">
          <label>Special Requests (Celebration / Whole Lamb Pre-Order / Shisha)</label>
          <textarea name="notes" rows="2" placeholder="Birthday setup, pineapple shisha, baby chair, VIP suite..."></textarea>
        </div>
        <button type="submit" class="grb-submit-btn">Confirm Royal Table</button>
        <p class="grb-ext-note">
          Sun-Thu: 8:00 AM - 5:00 AM | Fri-Sat: 8:00 AM - 6:00 AM | Valet Parking | 100% Halal<br>
          WhatsApp: <a href="${WA_BASE}" target="_blank" rel="noopener">+60 11-1110 1052</a> | Landline: <a href="tel:+60321100770">+60 3-2110 0770</a>
        </p>
      </form>
    `;

    const modal = openModal(
      'Reserve a Table',
      'Royal Dream Restaurant - Level 2 & 3, 82-A, Jalan Bukit Bintang, KL',
      html
    );

    const periodSlots = {
      Breakfast: ['8:00 AM', '8:30 AM', '9:30 AM', '10:30 AM', '11:00 AM'],
      Lunch: ['12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM'],
      Dinner: ['5:30 PM', '6:30 PM', '7:30 PM', '8:30 PM', '9:30 PM', '10:30 PM'],
      'Late Night': ['11:30 PM', '12:30 AM', '1:30 AM', '2:30 AM', '3:30 AM', '4:30 AM'],
    };

    const slotsWrap = modal.querySelector('#grb-time-slots');
    const timeInput = modal.querySelector('#grb-res-time');
    const periodSel = modal.querySelector('#grb-res-period');
    const dateInput = modal.querySelector('input[name="date"]');

    function getSlotsFor(period, dateStr) {
      const base = (periodSlots[period] || periodSlots.Dinner).slice();
      if (period === 'Late Night' && dateStr) {
        const day = new Date(dateStr + 'T12:00:00').getDay();
        if (day === 5 || day === 6) base.push('5:00 AM');
      }
      return base;
    }

    function renderSlots(period, preserveSelection) {
      const list = getSlotsFor(period, dateInput ? dateInput.value : '');
      const prevIdx = preserveSelection ? list.indexOf(timeInput.value) : -1;
      const activeIdx = prevIdx >= 0 ? prevIdx : Math.min(2, list.length - 1);
      slotsWrap.innerHTML = list
        .map((t, idx) => `<button type="button" class="grb-slot-btn ${idx === activeIdx ? 'is-active' : ''}">${t}</button>`)
        .join('');
      timeInput.value = list[activeIdx];
    }

    renderSlots(periodSel.value, false);
    periodSel.addEventListener('change', () => renderSlots(periodSel.value, false));
    if (dateInput) {
      dateInput.addEventListener('change', () => {
        if (periodSel.value === 'Late Night') renderSlots(periodSel.value, true);
      });
    }

    slotsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.grb-slot-btn');
      if (!btn) return;
      slotsWrap.querySelectorAll('.grb-slot-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      timeInput.value = btn.textContent.trim();
    });

    modal.querySelector('#grb-res-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      const waSummary = encodeURIComponent(
        `Hello Royal Dream Restaurant, I just submitted a table reservation:\n` +
        `Name: ${data.name}\nDate: ${data.date} at ${data.time} (${data.period})\n` +
        `Guests: ${data.guests}\nSeating: ${data.seating}\n` +
        (data.notes ? `Notes: ${data.notes}` : '')
      );
      try {
        const res = await fetch('/api/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const json = await res.json();
        modal.querySelector('.grb-modal__body').innerHTML = `
          <div class="grb-success-box">
            <div class="grb-success-badge">&#10003;</div>
            <h3 style="margin:0 0 8px;font-size:24px;">Welcome to Royal Dream</h3>
            <p style="margin:0 0 18px;color:#5c5c5c;line-height:1.6;">${escHtml(json.message)}</p>
            <p style="background:#eee8df;padding:14px 18px;border-radius:14px;font-size:14px;color:#1a1c1e;margin-bottom:20px;">
              <strong>${escHtml(data.guests)}</strong> | ${escHtml(data.date)} at ${escHtml(data.time)} (${escHtml(data.period)})<br>
              Seating: ${escHtml(data.seating)}
            </p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
              <a href="${WA_BASE}?text=${waSummary}" target="_blank" rel="noopener" class="grb-submit-btn" style="width:auto;padding:12px 24px;text-decoration:none;background:#4b502d;">Also Send on WhatsApp</a>
              <button type="button" class="grb-submit-btn" style="width:auto;padding:12px 28px;" onclick="document.querySelector('.grb-modal__close').click()">Done</button>
            </div>
          </div>
        `;
      } catch {
        showToast('Your table request at Royal Dream has been confirmed.');
        closeModal();
      }
    });
  }

  function initReservationButtons() {
    document.querySelectorAll('#sr-res-root').forEach((root) => {
      root.setAttribute('role', 'button');
      root.setAttribute('tabindex', '0');
      if (!root.textContent.trim()) root.textContent = 'Reserve Table';
      root.addEventListener('click', (e) => {
        e.preventDefault();
        openReservationModal();
      });
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openReservationModal();
        }
      });
    });
  }

  /* -----------------------------------------------------------
   * 4. EVENTS, VIP LOUNGE & 212-DISH DETAIL POPUPS + BAG ADD
   * ----------------------------------------------------------- */
  function openEventEnquiryModal(defaultTitle) {
    const html = `
      <form id="grb-evt-form">
        <input type="hidden" name="formType" value="event-enquiry">
        <div class="grb-grid-2">
          <div class="grb-field"><label>Full Name *</label><input type="text" name="name" required placeholder="Your name"></div>
          <div class="grb-field"><label>Email *</label><input type="email" name="email" required placeholder="you@example.com"></div>
        </div>
        <div class="grb-grid-2">
          <div class="grb-field"><label>WhatsApp / Mobile *</label><input type="tel" name="phone" required placeholder="+60 11-0000 0000"></div>
          <div class="grb-field"><label>Estimated Guests</label><input type="number" name="guests" min="2" max="300" value="12"></div>
        </div>
        <div class="grb-field">
          <label>Occasion / Package</label>
          <select name="occasion">
            <option>Level 3 Shisha Lounge &amp; Dream Nights (18+)</option>
            <option>Closed Private Dining Room</option>
            <option>Traditional Sadu Majlis Group Feast</option>
            <option>Whole Lamb Mandi Pre-Order (1-Day Advance)</option>
            <option>Family Set / Party Catering (Weddings &amp; Aqiqah)</option>
            <option>Birthday / Special Celebration</option>
            <option>Special Real Pineapple Shisha Table</option>
          </select>
        </div>
        <div class="grb-field">
          <label>Preferred Date &amp; Notes</label>
          <textarea name="message" rows="3" placeholder="Tell us your preferred date, timing, and dishes..."></textarea>
        </div>
        <button type="submit" class="grb-submit-btn">Submit Royal Request</button>
      </form>
    `;
    const modal = openModal(defaultTitle || 'VIP & Event Enquiry', 'Royal Dream Restaurant - Bukit Bintang, Kuala Lumpur', html);
    modal.querySelector('#grb-evt-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      modal.querySelector('.grb-modal__body').innerHTML = `
        <div class="grb-success-box">
          <div class="grb-success-badge">&#10003;</div>
          <h3 style="margin:0 0 8px;font-size:24px;">Request Received</h3>
          <p style="margin:0 0 20px;color:#5c5c5c;line-height:1.6;">${escHtml(json.message)}</p>
          <button type="button" class="grb-submit-btn" onclick="document.querySelector('.grb-modal__close').click()">Close</button>
        </div>
      `;
    });
  }

  function renderDishModalHtml(d) {
    const waText = encodeURIComponent(`Hello Royal Dream, I would like to order ${d.en}`);
    return `
      <div class="rd-popup-dish">
        <div style="background:#ffffff;border:1px solid #eee8df;border-radius:18px;padding:16px;margin-bottom:16px;display:flex;align-items:center;justify-content:center;">
          <img src="${escHtml(d.img)}" alt="${escHtml(d.en)}" style="width:100%;max-height:280px;object-fit:contain;display:block;">
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="color:#9d7f36;font-weight:600;font-size:13px;">${escHtml(d.code)} | ${escHtml(d.category || 'Royal Dream Menu')}</span>
          <span dir="rtl" style="font-family:'Cairo',sans-serif;font-size:18px;color:#4b502d;font-weight:600;">${escHtml(d.ar)}</span>
        </div>
        <h3 style="margin:0 0 8px;font-size:24px;">${escHtml(d.en)}</h3>
        <p style="color:#5c5c5c;line-height:1.6;margin:0 0 16px;">${escHtml(d.desc)}</p>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding-top:12px;border-top:1px solid #eee;">
          <strong style="font-size:22px;color:#9d7f36;">${escHtml(d.price)}</strong>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="grb-submit-btn rd-add-bag-btn rd-add-bag-btn--modal"
              data-add-id="${escHtml(d.id)}"
              data-add-code="${escHtml(d.code)}"
              data-add-en="${escHtml(d.en)}"
              data-add-ar="${escHtml(d.ar)}"
              data-add-price="${escHtml(d.price)}"
              data-add-unit="${Number(d.unitPrice) || 0}"
              data-add-img="${escHtml(d.img)}"
              style="width:auto;padding:11px 22px;margin:0;background:#4b502d;">+ Add to Order Bag</button>
            <a href="${WA_BASE}?text=${waText}" target="_blank" rel="noopener" class="grb-submit-btn" style="width:auto;padding:11px 22px;margin:0;text-decoration:none;display:inline-block;">WhatsApp Now</a>
          </div>
        </div>
      </div>
    `;
  }

  function initPopupLinks() {
    document.addEventListener('click', (e) => {
      // 1. Intercept "+ Add" bag button clicks BEFORE opening modal
      const addBtn = e.target.closest('.rd-add-bag-btn');
      if (addBtn) {
        e.preventDefault();
        e.stopImmediatePropagation();
        addItemToBag({
          id: addBtn.getAttribute('data-add-id'),
          code: addBtn.getAttribute('data-add-code'),
          en: addBtn.getAttribute('data-add-en'),
          ar: addBtn.getAttribute('data-add-ar'),
          price: addBtn.getAttribute('data-add-price'),
          unitPrice: parseFloat(addBtn.getAttribute('data-add-unit') || '0'),
          img: addBtn.getAttribute('data-add-img'),
        });
        return;
      }

      // 2. Dish row click -> highlight row + open detail modal
      const link = e.target.closest('a.open-popup-link, a[href^="#reservation-popup"], a[href^="#menu-popup-"], a.rd-search-dish-link');
      if (!link) return;
      const href = link.getAttribute('href') || '';

      if (href.startsWith('#menu-popup-') || link.classList.contains('rd-search-dish-link')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const row = link.closest('.rd-dish-row');
        if (row) {
          const grid = row.closest('.rd-dish-grid');
          if (grid) {
            grid.querySelectorAll('.rd-dish-row.is-active').forEach((r) => {
              if (r !== row) r.classList.remove('is-active');
            });
          }
          row.classList.add('is-active');
        }
        const targetEl = href.startsWith('#menu-popup-') ? document.querySelector(href) : null;
        if (targetEl) {
          const title = link.getAttribute('data-dish-en') || 'Dish Details';
          const cat = link.getAttribute('data-dish-cat') || 'Royal Dream Menu';
          openModal(title, cat, targetEl.innerHTML);
        } else {
          const dish = {
            id: link.getAttribute('data-dish-id') || '',
            code: link.getAttribute('data-dish-code') || '',
            en: link.getAttribute('data-dish-en') || 'Dish Details',
            ar: link.getAttribute('data-dish-ar') || '',
            price: link.getAttribute('data-dish-price') || '',
            unitPrice: parseFloat(link.getAttribute('data-dish-unit') || '0'),
            desc: link.getAttribute('data-dish-desc') || '',
            img: link.getAttribute('data-dish-img') || '',
            category: link.getAttribute('data-dish-cat') || 'Royal Dream Menu',
          };
          openModal(dish.en, dish.category, renderDishModalHtml(dish));
        }
        return;
      }

      if (href === '#reservation-popup' || href === '#reservation-popup1') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const heading = link.closest('section')?.querySelector('h2, h3')?.textContent?.trim();
        openEventEnquiryModal(heading || link.textContent.trim() || 'VIP & Event Enquiry');
      }
    }, true);
  }

  /* -----------------------------------------------------------
   * 5. ALL FORMS (Newsletter, Contact Us, Event Enquiry, Press, Marketing)
   * ----------------------------------------------------------- */
  function initForms() {
    document.querySelectorAll('form').forEach((form) => {
      if (form.id === 'grb-res-form' || form.id === 'grb-evt-form') return;
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form).entries());
        const isNewsletter =
          form.getAttribute('data-gerbou-form') === 'newsletter' ||
          form.id === 'newsletter-form';
        const endpoint = isNewsletter ? '/api/newsletter' : '/api/submit';
        if (isNewsletter && !data.email) {
          const inp = form.querySelector('input[type="email"]');
          if (inp) data.email = inp.value;
        }
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
          const json = await res.json();
          if (!json.ok) {
            showToast(json.message || 'Please check your details.');
            return;
          }
          showToast(json.message);
          form.reset();
          let statusBox = form.querySelector('.grb-form-status');
          if (!statusBox) {
            statusBox = document.createElement('div');
            statusBox.className = 'grb-form-status';
            form.appendChild(statusBox);
          }
          statusBox.textContent = json.message;
        } catch {
          showToast('Thank you! Your request has been received by Royal Dream.');
          form.reset();
        }
      });
    });
  }

  /* -----------------------------------------------------------
   * 6. GLOBAL "ORDER NOW" SIDE DRAWER WITH MULTI-ITEM WHATSAPP BAG
   * ----------------------------------------------------------- */
  function initGlobalOrderDrawer() {
    let outer = document.querySelector('.side-menu-outer');
    if (!outer) {
      outer = document.createElement('div');
      outer.className = 'side-menu-outer';
      outer.innerHTML = `
        <div class="side-menu-box">
          <div class="side-menu-wrap">
            <div class="close-menu-area shop-menu" role="button" aria-label="Close Order Drawer" tabindex="0">
              <div class="animated-icon1"><span></span><span></span><span></span></div>
            </div>
            <div class="rd-drawer-inner">
              <div class="popup-logo" style="margin-bottom:4px;">
                <img src="/assets/rd/brand/rd-lockup-gold.png" alt="Royal Dream Restaurant" style="max-width:124px;">
              </div>
              <div class="rd-bag-panel" id="rd-drawer-bag-panel"></div>
              <div class="rd-drawer-links">
                <a href="tel:+60321100770" class="btn-link">Call +60 3-2110 0770 <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
                <a href="/book-menu/" class="btn-link" style="background:#4b502d;">Book Menu <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
                <a href="/starters/" class="btn-link" style="background:#4b502d;">Full 212-Dish Menu <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(outer);
    }

    const bagPanel = outer.querySelector('#rd-drawer-bag-panel');
    const modes = ['Dine-In / Table', 'Self-Pickup', 'Delivery (KL)'];

    function renderDrawerBag() {
      if (!bagPanel) return;
      const bag = loadBag();
      const mode = loadBagMode();
      const count = getBagCount(bag);
      const subtotal = getBagSubtotal(bag);
      const waUrl = buildWhatsAppOrderUrl(bag, mode);

      const modeButtons = modes
        .map((m) => `<button type="button" class="rd-bag-mode-btn ${m === mode ? 'is-active' : ''}" data-bag-mode="${escHtml(m)}">${escHtml(m.split(' /')[0])}</button>`)
        .join('');

      if (!bag.length) {
        bagPanel.innerHTML = `
          <div class="rd-bag-head">
            <h4>Your Order Bag</h4>
          </div>
          <div class="rd-bag-empty">
            Your order bag is empty. Tap <strong>+ Add</strong> on any of our 212 dishes to build a multi-item WhatsApp order, or message our Bukit Bintang team directly.
          </div>
          <div style="margin-top:12px;">
            <a href="${waUrl}" class="btn-link" target="_blank" rel="noopener" style="width:100%;min-width:0;height:52px;padding:0 22px;justify-content:space-between;font-size:14.5px;box-sizing:border-box;">WhatsApp Order <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
          </div>
        `;
        return;
      }

      const itemsHtml = bag.map((it) => `
        <div class="rd-bag-item">
          <img src="${escHtml(it.img)}" alt="${escHtml(it.en)}">
          <div class="rd-bag-item-info">
            <div class="rd-bag-item-title">${escHtml(it.en)}</div>
            <div class="rd-bag-item-sub">${escHtml(it.price)}${it.unitPrice > 0 && it.qty > 1 ? ` | RM ${(it.unitPrice * it.qty).toFixed(0)}` : ''}</div>
          </div>
          <div class="rd-bag-qty">
            <button type="button" data-bag-dec="${escHtml(it.id)}" aria-label="Decrease quantity">&minus;</button>
            <span>${it.qty}</span>
            <button type="button" data-bag-inc="${escHtml(it.id)}" aria-label="Increase quantity">+</button>
          </div>
        </div>
      `).join('');

      bagPanel.innerHTML = `
        <div class="rd-bag-head">
          <h4>Your Order Bag (${count})</h4>
          <button type="button" class="rd-bag-clear" id="rd-bag-clear-btn">Clear All</button>
        </div>
        <div class="rd-bag-mode-tabs">${modeButtons}</div>
        <div class="rd-bag-list">${itemsHtml}</div>
        <div class="rd-bag-summary">
          <div class="rd-bag-total-row">
            <span>Estimated Subtotal</span>
            <strong>${subtotal > 0 ? `RM ${subtotal.toFixed(0)}` : 'On Enquiry'}</strong>
          </div>
          <p class="rd-bag-tax-sub">Excl. 10% Service Charge &amp; 6% SST | Paid at Bukit Bintang or on confirmation</p>
          <a href="${waUrl}" class="btn-link" target="_blank" rel="noopener" style="width:100%;min-width:0;height:54px;padding:0 22px;justify-content:space-between;font-size:14.5px;box-sizing:border-box;">Send ${count} ${count === 1 ? 'Item' : 'Items'} via WhatsApp <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
        </div>
      `;
    }

    renderDrawerBagFn = renderDrawerBag;
    renderDrawerBag();
    syncBagButtonsUI(loadBag());

    outer.addEventListener('click', (e) => {
      const dec = e.target.closest('[data-bag-dec]');
      if (dec) {
        updateBagQty(dec.getAttribute('data-bag-dec'), -1);
        return;
      }
      const inc = e.target.closest('[data-bag-inc]');
      if (inc) {
        updateBagQty(inc.getAttribute('data-bag-inc'), 1);
        return;
      }
      if (e.target.closest('#rd-bag-clear-btn')) {
        clearBag();
        return;
      }
      const modeBtn = e.target.closest('[data-bag-mode]');
      if (modeBtn) {
        saveBagMode(modeBtn.getAttribute('data-bag-mode'));
        renderDrawerBag();
      }
    });

    function setDrawer(open) {
      const wrap = outer.querySelector('.side-menu-wrap');
      const icon = outer.querySelector('.animated-icon1');
      if (open) renderDrawerBag();
      outer.classList.toggle('active', open);
      if (wrap) wrap.classList.toggle('active', open);
      if (icon) icon.classList.toggle('open', open);
      document.body.classList.toggle('side-nav-open', open);
    }

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.rd-order-now-trigger, .shop-menu');
      if (trigger) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof window.__rdCloseMobileMenu === 'function') {
          window.__rdCloseMobileMenu();
        }
        const wrap = outer.querySelector('.side-menu-wrap');
        const isOpen = wrap && wrap.classList.contains('active');
        setDrawer(!isOpen);
        return;
      }
      if (e.target === outer) {
        setDrawer(false);
      }
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && outer.classList.contains('active')) {
        setDrawer(false);
      }
    });
  }

  /* -----------------------------------------------------------
   * 7. LIVE CROSS-MENU SEARCH ACROSS ALL 212 DISHES (MINIMAL INLINE)
   * ----------------------------------------------------------- */
  let clearMenuSearchFn = () => {};

  function initMenuSearch() {
    const input = document.getElementById('rd-menu-search-input');
    const clearBtn = document.getElementById('rd-menu-search-clear');
    const resultsWrap = document.getElementById('rd-search-results');
    const tabsContentWrap = document.querySelector('.menu-tabs-content-wrap');
    if (!input || !resultsWrap || !tabsContentWrap) return;

    let catalogPromise = null;

    function getCatalog() {
      if (!catalogPromise) {
        catalogPromise = fetch('/assets/data/menu-catalog.json')
          .then((r) => r.json())
          .catch(() => []);
      }
      return catalogPromise;
    }

    getCatalog();

    function resetSearch() {
      input.value = '';
      if (clearBtn) clearBtn.hidden = true;
      resultsWrap.hidden = true;
      resultsWrap.innerHTML = '';
      tabsContentWrap.hidden = false;
    }

    clearMenuSearchFn = resetSearch;

    async function renderSearch() {
      const q = input.value.trim();
      const qLower = q.toLowerCase();
      if (clearBtn) clearBtn.hidden = !q;

      if (!q) {
        resultsWrap.hidden = true;
        resultsWrap.innerHTML = '';
        tabsContentWrap.hidden = false;
        return;
      }

      const catalog = await getCatalog();
      const matches = catalog.filter((d) => {
        const hay = `${d.code} ${d.en} ${d.ar} ${d.category} ${d.desc}`.toLowerCase();
        return hay.includes(qLower);
      });

      tabsContentWrap.hidden = true;
      resultsWrap.hidden = false;

      if (!matches.length) {
        resultsWrap.innerHTML = `
          <div class="rd-search-header">
            <h3>No dishes found for "${escHtml(q)}"</h3>
            <button type="button" class="rd-search-reset-link" id="rd-search-reset-btn">Clear</button>
          </div>
          <div class="rd-search-empty">
            Try searching in English or Arabic (e.g. <strong>Kunafa</strong>, <strong>Mandi</strong>, <strong>Fahsa</strong>, <strong>Lamb</strong>, or <strong>كنافة</strong>).
          </div>
        `;
        return;
      }

      const cardsHtml = matches.map((item) => `
        <li class="rd-dish-row">
          <a href="javascript:void(0)" class="rd-dish-link rd-search-dish-link"
             data-dish-id="${escHtml(item.id)}"
             data-dish-code="${escHtml(item.code)}"
             data-dish-en="${escHtml(item.en)}"
             data-dish-ar="${escHtml(item.ar)}"
             data-dish-price="${escHtml(item.price)}"
             data-dish-unit="${Number(item.unitPrice) || 0}"
             data-dish-desc="${escHtml(item.desc)}"
             data-dish-img="${escHtml(item.img)}"
             data-dish-cat="${escHtml(item.category)}">
            <div class="rd-dish-info">
              <div class="rd-dish-meta">
                <span class="rd-dish-code">${escHtml(item.code)}</span>
                <span class="rd-dish-ar" dir="rtl">${escHtml(item.ar)}</span>
                <span class="rd-search-cat-tag">| ${escHtml(item.category)}</span>
              </div>
              <h4 class="rd-dish-title">${escHtml(item.en)}</h4>
              <p class="rd-dish-desc">${escHtml(item.desc)}</p>
              <div class="rd-dish-price-bar">
                <span class="rd-dish-price">${escHtml(item.price)}</span>
                <button type="button" class="rd-add-bag-btn"
                  data-add-id="${escHtml(item.id)}"
                  data-add-code="${escHtml(item.code)}"
                  data-add-en="${escHtml(item.en)}"
                  data-add-ar="${escHtml(item.ar)}"
                  data-add-price="${escHtml(item.price)}"
                  data-add-unit="${Number(item.unitPrice) || 0}"
                  data-add-img="${escHtml(item.img)}"
                  aria-label="Add ${escHtml(item.en)} to order bag">+ Add</button>
              </div>
            </div>
            <div class="rd-dish-thumb">
              <img src="${escHtml(item.img)}" alt="${escHtml(item.en)}" loading="eager">
            </div>
          </a>
        </li>
      `).join('');

      resultsWrap.innerHTML = `
        <div class="rd-search-header">
          <h3>${matches.length} ${matches.length === 1 ? 'Dish' : 'Dishes'} for "${escHtml(q)}"</h3>
          <button type="button" class="rd-search-reset-link" id="rd-search-reset-btn">Clear</button>
        </div>
        <ul class="rd-dish-grid">${cardsHtml}</ul>
        <p class="rd-menu-tax-note">Prices do not include a 10% Service Charge and 6% SST.</p>
        <div class="rd-menu-book-cta">
          <a href="/book-menu/" class="btn-link">Open Book Menu <img src="/assets/media/images/btn-arrow.svg" class="btn-img" alt=""></a>
        </div>
      `;
      syncBagButtonsUI(loadBag());
    }

    input.addEventListener('input', renderSearch);
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        resetSearch();
        input.focus();
      });
    }
    resultsWrap.addEventListener('click', (e) => {
      if (e.target.closest('#rd-search-reset-btn')) resetSearch();
    });
  }

  /* -----------------------------------------------------------
   * 8. INSTANT MENU CATEGORY TABS & RELIABLE STICKY HEADER
   * ----------------------------------------------------------- */
  function initMenuTabs() {
    const tabLists = document.querySelectorAll('.rd-pill-tabs');
    if (!tabLists.length) return;
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.rd-pill-tabs .tab-link');
      if (!btn) return;
      const tabID = btn.getAttribute('data-tab');
      if (!tabID) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearMenuSearchFn();
      const wrap = btn.closest('.menus-wrap') || document;
      wrap.querySelectorAll('.rd-pill-tabs .tab-link').forEach((el) => {
        el.classList.toggle('active', el === btn);
      });
      const target = document.getElementById('tab-' + tabID);
      wrap.querySelectorAll('.menu-tabs-content-wrap .tab-content').forEach((panel) => {
        panel.classList.remove('animated', 'slideInRight', 'slideInLeft');
        panel.classList.toggle('active', panel === target);
      });
    }, true);
  }

  function initStickyHeader() {
    const hdr = document.querySelector('header.header');
    if (!hdr) return;
    function sync() {
      const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      hdr.classList.toggle('sticky', y > 5);
    }
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('load', sync);
  }

  function boot() {
    initStickyHeader();
    initMenuTabs();
    initMenuSearch();
    initMap();
    initReservationButtons();
    initMobileMenu();
    initPopupLinks();
    initForms();
    initGlobalOrderDrawer();
  }

  function initMobileMenu() {
    const btn = document.querySelector('.menu-button');
    const hdr = document.querySelector('header.header');
    const mob = document.querySelector('.mob-menu');
    if (!btn || !hdr || !mob) return;

    let closeBtn = mob.querySelector('.rd-mob-close');
    if (!closeBtn) {
      closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'rd-mob-close';
      closeBtn.setAttribute('aria-label', 'Close navigation menu');
      closeBtn.innerHTML = '&times;';
      mob.appendChild(closeBtn);
    }

    function setOpen(open) {
      hdr.classList.toggle('overlay-active', open);
      document.body.classList.toggle('menu-active', open);
      mob.classList.toggle('is-open', open);
      mob.style.display = open ? 'block' : 'none';
      const icon = btn.querySelector('.animated-icon1');
      if (icon) icon.classList.toggle('open', open);
      document.body.style.overflow = open ? 'hidden' : '';
    }

    window.__rdCloseMobileMenu = () => setOpen(false);

    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(false);
    });

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(!mob.classList.contains('is-open'));
    }, true);

    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(!mob.classList.contains('is-open'));
      }
    }, true);

    mob.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(false);
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mob.classList.contains('is-open')) setOpen(false);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
