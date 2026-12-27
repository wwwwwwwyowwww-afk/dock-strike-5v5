/* ==========================================================================
   hud.js — CS:GO 風格 HUD、雷達、狙擊鏡、閃光致盲、買槍選單與 Tab 記分板
   ========================================================================== */
window.DS = window.DS || {};

DS.HUD = (() => {
  const el = {};

  function init() {
    el.overlay = document.getElementById('overlay');
    el.hud = document.getElementById('hud');
    el.hpVal = document.getElementById('hp-val');
    el.hpWrap = document.getElementById('hp-wrap');
    el.armorVal = document.getElementById('armor-val');
    el.helmetBadge = document.getElementById('helmet-badge');
    el.moneyVal = document.getElementById('money-val');
    el.buyHint = document.getElementById('buy-hint');
    el.weaponName = document.getElementById('weapon-name');
    el.ammoText = document.getElementById('ammo-text');
    el.actionHint = document.getElementById('action-hint');
    el.scoreBlue = document.getElementById('score-blue');
    el.scoreRed = document.getElementById('score-red');
    el.roundTimer = document.getElementById('round-timer');
    el.roundNum = document.getElementById('round-num');
    el.bluePips = document.getElementById('blue-pips');
    el.redPips = document.getElementById('red-pips');
    el.killfeed = document.getElementById('killfeed');
    el.banner = document.getElementById('banner');
    el.bannerTitle = document.getElementById('banner-title');
    el.bannerSub = document.getElementById('banner-sub');
    el.spectateBar = document.getElementById('spectate-bar');
    el.hitmarker = document.getElementById('hitmarker');
    el.damageFlash = document.getElementById('damage-flash');
    el.damageIndicator = document.getElementById('damage-indicator');
    el.flashOverlay = document.getElementById('flashbang-overlay');
    el.scopeOverlay = document.getElementById('scope-overlay');
    el.scopeZoomBadge = document.getElementById('scope-zoom-badge');
    el.crosshair = document.getElementById('crosshair');
    el.chTop = document.getElementById('ch-top');
    el.chBot = document.getElementById('ch-bot');
    el.chLeft = document.getElementById('ch-left');
    el.chRight = document.getElementById('ch-right');
    el.chDot = document.getElementById('ch-dot');
    el.progressWrap = document.getElementById('progress-wrap');
    el.progressLabel = document.getElementById('progress-label');
    el.progressFill = document.getElementById('progress-fill');
    el.buyMenu = document.getElementById('buy-menu');
    el.buyCash = document.getElementById('buy-cash');
    el.scoreboardModal = document.getElementById('scoreboard-modal');
    el.sbBlueBody = document.getElementById('sb-blue-body');
    el.sbRedBody = document.getElementById('sb-red-body');
    el.radarCanvas = document.getElementById('radar');
    el.radarCtx = el.radarCanvas.getContext('2d');
    el.radarCallout = document.getElementById('radar-callout');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  function updateVitalsAndWeapon(player, state) {
    el.hpVal.textContent = Math.max(0, Math.ceil(player.hp));
    el.hpWrap.classList.toggle('low', player.hp <= 30 && player.alive);
    el.armorVal.textContent = Math.max(0, Math.ceil(player.armor));
    el.helmetBadge.style.display = player.helmet ? 'inline-block' : 'none';
    el.moneyVal.textContent = `$${player.money}`;
    el.buyHint.textContent = state.canBuy ? '[B] 可買槍' : '已過買槍時段';

    const wId = player.equippedId;
    const w = DS.WEAPONS[wId];
    el.weaponName.textContent = player.reloading ? `${w.name} (換彈中...)` : w.name;

    if (w.type === 'knife') {
      el.ammoText.textContent = '∞';
      el.actionHint.textContent = '左鍵輕砍 / 右鍵重擊 | [F] 檢視';
    } else if (w.type === 'grenade') {
      const cnt = player.grenades[w.grenadeType] || 0;
      el.ammoText.textContent = `${cnt} 枚`;
      el.actionHint.textContent = '左鍵遠投 / 右鍵輕拋 | 鬆開擲出';
    } else if (w.id === 'awp') {
      el.ammoText.textContent = `${player.ammo[wId]} / ${player.reserve[wId]}`;
      el.actionHint.textContent = `右鍵開鏡 (${player.scopeLevel}x) | [Q] 切槍 | [Ctrl] 蹲下`;
    } else {
      el.ammoText.textContent = `${player.ammo[wId]} / ${player.reserve[wId]}`;
      el.actionHint.textContent = '[R] 換彈 | [Q] 切槍 | [F] 檢視 | [Ctrl] 蹲下';
    }

    // 更新底部武器欄位顯示
    const slotMap = {
      1: DS.WEAPONS[player.primaryId].shortName,
      2: DS.WEAPONS[player.secondaryId].shortName,
      3: '小刀',
      4: `HE ×${player.grenades.he}`,
      5: `閃光 ×${player.grenades.flash}`,
      6: `煙霧 ×${player.grenades.smoke}`
    };
    for (let s = 1; s <= 6; s++) {
      const pill = document.getElementById(`slot-pill-${s}`);
      if (!pill) continue;
      pill.textContent = `[${s}] ${slotMap[s]}`;
      const isActive = w.slot === s;
      const isEmpty = (s === 4 && player.grenades.he <= 0) ||
                      (s === 5 && player.grenades.flash <= 0) ||
                      (s === 6 && player.grenades.smoke <= 0);
      pill.classList.toggle('active', isActive);
      pill.classList.toggle('empty', isEmpty);
    }
  }

  function updateTopBar(state, player, bots) {
    el.scoreBlue.textContent = state.scoreBlue;
    el.scoreRed.textContent = state.scoreRed;
    el.roundTimer.textContent = state.gameMode === 'round' ? formatTime(state.roundTimeLeft) : '死鬥模式';
    el.roundNum.textContent = state.gameMode === 'round' ? `ROUND ${state.roundNumber}` : '目標 30 擊殺';

    // Blue Pips (Player + 4 Blue Bots)
    let bHtml = `<div class="avatar-pip blue self ${player.alive ? 'alive' : 'dead'}">${player.alive ? '你' : '✕'}</div>`;
    bots.filter(b => b.team === 'blue').forEach(b => {
      bHtml += `<div class="avatar-pip blue ${b.alive ? 'alive' : 'dead'}">${b.alive ? 'CT' : '✕'}</div>`;
    });
    el.bluePips.innerHTML = bHtml;

    let rHtml = '';
    bots.filter(b => b.team === 'red').forEach(b => {
      rHtml += `<div class="avatar-pip red ${b.alive ? 'alive' : 'dead'}">${b.alive ? 'T' : '✕'}</div>`;
    });
    el.redPips.innerHTML = rHtml;
  }

  function updateCrosshairAndScope(player, speed, crosshairStyle) {
    const isSniper = player.equippedId === 'awp';
    const scoped = isSniper && player.scopeLevel > 0 && player.alive;

    // AWP 開鏡畫面
    el.scopeOverlay.style.display = scoped ? 'block' : 'none';
    if (scoped) {
      el.scopeZoomBadge.textContent = `${player.scopeLevel}x ZOOM`;
      el.scopeOverlay.classList.toggle('blurred', speed > 1.8 || !player.grounded);
      el.crosshair.style.display = 'none';
      return;
    }

    // AWP 未開鏡時，與 CS:GO 一樣隱藏十字準星（考驗盲狙距離感！）
    if ((isSniper && player.alive) || !player.alive) {
      el.crosshair.style.display = 'none';
      return;
    }

    el.crosshair.style.display = 'block';
    const isDot = crosshairStyle === 'dot';
    const isStatic = crosshairStyle === 'static';
    el.chDot.style.display = isDot ? 'block' : 'none';
    [el.chTop, el.chBot, el.chLeft, el.chRight].forEach(line => {
      line.style.display = isDot ? 'none' : 'block';
    });

    if (!isDot) {
      const moveGap = isStatic ? 0 : (speed * 0.9 + (player.crouching ? -2 : 0));
      const bloomGap = isStatic ? 0 : player.bloom * 360;
      const gap = Math.max(3, Math.round(5 + moveGap + bloomGap));
      el.chTop.style.bottom = gap + 'px';
      el.chBot.style.top = gap + 'px';
      el.chLeft.style.right = gap + 'px';
      el.chRight.style.left = gap + 'px';
    }
  }

  function updateProgress(player) {
    if (player.reloading) {
      const w = DS.WEAPONS[player.equippedId];
      const pct = Math.min(100, Math.max(0, (1 - player.reloadTimer / w.reloadTime) * 100));
      el.progressWrap.style.display = 'block';
      el.progressLabel.textContent = '換彈中...';
      el.progressFill.style.width = `${pct}%`;
    } else if (player.pinPulled) {
      el.progressWrap.style.display = 'block';
      el.progressLabel.textContent = player.throwPower > 12 ? '準備遠投 (鬆開擲出)' : '準備輕拋 (鬆開擲出)';
      el.progressFill.style.width = '100%';
    } else {
      el.progressWrap.style.display = 'none';
    }
  }

  function addKillFeed(killer, killerTeam, victim, victimTeam, weapon, flags = {}) {
    const div = document.createElement('div');
    div.className = 'kf-item' + (killer === '你 (Player)' ? ' my-kill' : '');
    const kc = killerTeam === 'blue' ? '#5ca8e6' : '#e6a945';
    const vc = victimTeam === 'blue' ? '#5ca8e6' : '#e6a945';

    let badges = `<span class="kf-badge">${weapon}</span>`;
    if (flags.wallbang) badges += `<span class="kf-badge wall">穿牆</span>`;
    if (flags.noscope) badges += `<span class="kf-badge noscope">盲狙</span>`;
    if (flags.flashed) badges += `<span class="kf-badge flash">致盲擊殺</span>`;
    if (flags.isHead) badges += `<span class="kf-badge hs">爆頭</span>`;

    div.innerHTML = `<span style="color:${kc};font-weight:700">${killer}</span> ${badges} <span style="color:${vc};font-weight:700">${victim}</span>`;
    el.killfeed.prepend(div);
    setTimeout(() => div.remove(), 5500);
  }

  function showHitmarker(isHead) {
    el.hitmarker.className = isHead ? 'hs' : '';
    el.hitmarker.style.opacity = '1';
    setTimeout(() => { el.hitmarker.style.opacity = '0'; }, 120);
  }

  function showDamage(attackerPos, playerPos, playerYaw) {
    el.damageFlash.style.boxShadow = 'inset 0 0 110px rgba(232, 45, 45, 0.72)';
    setTimeout(() => {
      el.damageFlash.style.boxShadow = 'inset 0 0 110px rgba(232, 45, 45, 0)';
    }, 150);

    if (attackerPos) {
      const dx = attackerPos.x - playerPos.x;
      const dz = attackerPos.z - playerPos.z;
      const angleToEnemy = Math.atan2(-dx, -dz);
      const relAngle = playerYaw - angleToEnemy;
      el.damageIndicator.style.transform = `rotate(${relAngle}rad)`;
      el.damageIndicator.style.opacity = '1';
      setTimeout(() => { el.damageIndicator.style.opacity = '0'; }, 420);
    }
  }

  function updateFlashOverlay(blindTimer) {
    const op = Math.min(1, Math.max(0, blindTimer / 1.4));
    el.flashOverlay.style.opacity = op.toFixed(3);
  }

  function showBanner(title, sub) {
    el.bannerTitle.textContent = title;
    el.bannerSub.textContent = sub || '';
    el.banner.style.display = 'block';
  }

  function hideBanner() {
    el.banner.style.display = 'none';
  }

  function drawRadar(player, bots) {
    const ctx = el.radarCtx;
    const rw = el.radarCanvas.width;
    const rh = el.radarCanvas.height;
    ctx.fillStyle = '#0c161c';
    ctx.fillRect(0, 0, rw, rh);

    const toRX = x => ((x + DS.MAP.W / 2) / DS.MAP.W) * rw;
    const toRY = z => ((z + DS.MAP.D / 2) / DS.MAP.D) * rh;

    // 貨櫃與木箱方塊
    DS.Map.colliders.forEach(c => {
      if (c.minY > 0.5) return;
      ctx.fillStyle = c.penetrable ? 'rgba(180, 140, 88, 0.45)' : 'rgba(120, 165, 190, 0.42)';
      ctx.fillRect(
        toRX(c.minX),
        toRY(c.minZ),
        ((c.maxX - c.minX) / DS.MAP.W) * rw,
        ((c.maxZ - c.minZ) / DS.MAP.D) * rh
      );
    });

    // 煙霧團標記
    DS.Grenades.smokes.forEach(s => {
      ctx.fillStyle = 'rgba(210, 220, 230, 0.55)';
      ctx.beginPath();
      ctx.arc(toRX(s.pos.x), toRY(s.pos.z), (s.radius / DS.MAP.W) * rw, 0, Math.PI * 2);
      ctx.fill();
    });

    // 隊友與已被目視的敵人
    bots.forEach(b => {
      if (!b.alive) return;
      if (b.team === 'blue' || b.spotted) {
        ctx.fillStyle = b.team === 'blue' ? '#5ca8e6' : '#ff5555';
        ctx.beginPath();
        ctx.arc(toRX(b.pos.x), toRY(b.pos.z), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 玩家視野扇形
    if (player.alive) {
      const px = toRX(player.pos.x);
      const py = toRY(player.pos.z);
      ctx.fillStyle = 'rgba(94, 255, 108, 0.22)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      const lookAngle = -player.yaw - Math.PI / 2;
      ctx.arc(px, py, 18, lookAngle - 0.55, lookAngle + 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5eff6c';
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    el.radarCallout.textContent = DS.Map.getCallout(player.pos);
  }

  function refreshBuyMenu(player, state) {
    el.buyCash.textContent = `$${player.money}`;
    document.querySelectorAll('.buy-item').forEach(btn => {
      const item = btn.dataset.buy;
      const price = state.gameMode === 'tdm' ? 0 : Number(btn.dataset.price);
      const priceSpan = btn.querySelector('.buy-item-price');
      if (priceSpan) priceSpan.textContent = price === 0 ? 'FREE' : `$${price}`;

      let disabled = !state.canBuy || player.money < price;
      let equipped = false;

      if (item === player.primaryId || item === player.secondaryId) equipped = true;
      if (item === 'kevlar' && player.armor >= 100 && player.helmet) { equipped = true; disabled = true; }
      if (item === 'he' && player.grenades.he >= DS.WEAPONS.he.maxCarry) { equipped = true; disabled = true; }
      if (item === 'flash' && player.grenades.flash >= DS.WEAPONS.flash.maxCarry) { equipped = true; disabled = true; }
      if (item === 'smoke' && player.grenades.smoke >= DS.WEAPONS.smoke.maxCarry) { equipped = true; disabled = true; }

      btn.disabled = disabled;
      btn.classList.toggle('equipped', equipped);
    });
  }

  function renderScoreboard(player, bots) {
    const blueList = [
      {
        name: '你 (Player)',
        kills: player.kills,
        deaths: player.deaths,
        dmg: player.damageDealt,
        money: player.money,
        alive: player.alive,
        self: true
      },
      ...bots.filter(b => b.team === 'blue').map(b => ({
        name: b.name,
        kills: b.kills,
        deaths: b.deaths,
        dmg: b.damageDealt,
        money: b.money,
        alive: b.alive,
        self: false
      }))
    ].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);

    const redList = bots.filter(b => b.team === 'red').map(b => ({
      name: b.name,
      kills: b.kills,
      deaths: b.deaths,
      dmg: b.damageDealt,
      money: b.money,
      alive: b.alive,
      self: false
    })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);

    const makeRows = list => list.map(r => `
      <tr class="${r.self ? 'sb-row-self' : ''} ${r.alive ? '' : 'sb-row-dead'}">
        <td>${r.name} ${r.alive ? '' : '<span style="color:#ff6b6b">[陣亡]</span>'}</td>
        <td>${r.kills}</td>
        <td>${r.deaths}</td>
        <td>${Math.round(r.dmg)}</td>
        <td style="color:#7ee88b">$${r.money}</td>
      </tr>
    `).join('');

    el.sbBlueBody.innerHTML = makeRows(blueList);
    el.sbRedBody.innerHTML = makeRows(redList);
  }

  return {
    el,
    init,
    updateVitalsAndWeapon,
    updateTopBar,
    updateCrosshairAndScope,
    updateProgress,
    addKillFeed,
    showHitmarker,
    showDamage,
    updateFlashOverlay,
    showBanner,
    hideBanner,
    drawRadar,
    refreshBuyMenu,
    renderScoreboard
  };
})();
