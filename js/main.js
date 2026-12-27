/* ==========================================================================
   main.js — 主遊戲迴圈、角色物理、AWP 開鏡、穿牆射擊、經濟與投擲物整合
   ========================================================================== */
window.DS = window.DS || {};

(() => {
  DS.HUD.init();

  // ================= 1. Three.js 場景、攝影機與光影 =================
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bc2db);
  scene.fog = new THREE.FogExp2(0x9bc2db, 0.0075);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 280);
  scene.add(camera);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('game-container').appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0xe5f2ff, 0x45505a, 0.88);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4de, 0.98);
  sunLight.position.set(36, 56, 28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.left = -52;
  sunLight.shadow.camera.right = 52;
  sunLight.shadow.camera.top = 36;
  sunLight.shadow.camera.bottom = -36;
  scene.add(sunLight);

  DS.Map.build(scene);
  DS.Viewmodels.init(camera);

  // ================= 2. 遊戲全域狀態 =================
  const state = {
    gameMode: 'round',      // 'round' | 'tdm'
    defaultPrimary: 'awp',  // 'awp' | 'ak47' | 'm4a4'
    crosshairStyle: 'dynamic',
    sensitivity: 1.0,
    isLocked: false,
    buyMenuOpen: false,
    gameStarted: false,
    roundNumber: 1,
    roundTimeLeft: DS.MAP.ROUND_TIME,
    buyTimeLeft: DS.MAP.BUY_TIME,
    canBuy: true,
    scoreBlue: 0,
    scoreRed: 0,
    lossStreakBlue: 0,
    roundEnding: false
  };

  const player = {
    team: 'blue',
    pos: new THREE.Vector3(-35, DS.MAP.EYE_STAND, 0),
    footY: 0,
    velY: 0,
    currentEye: DS.MAP.EYE_STAND,
    crouching: false,
    grounded: true,
    yaw: -Math.PI / 2,
    pitch: 0,
    hp: 100,
    armor: 100,
    helmet: true,
    money: 5500,
    alive: true,
    primaryId: 'awp',
    secondaryId: 'usps',
    equippedId: 'awp',
    lastEquippedId: 'usps',
    ammo: { ak47: 30, m4a4: 30, awp: 10, usps: 12, deagle: 7 },
    reserve: { ak47: 90, m4a4: 90, awp: 30, usps: 24, deagle: 35 },
    grenades: { he: 1, flash: 2, smoke: 1 },
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    bloom: 0,
    recoilCount: 0,
    scopeLevel: 0,
    pendingRescope: false,
    boltTimer: 0,
    inspectTimer: 0,
    pinPulled: false,
    throwPower: 18.5,
    blindTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    respawnTimer: 0,
    spectateIdx: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0
  };

  const keys = {};
  let leftMouseDown = false;
  let vmRecoilZ = 0;
  let vmSwing = 0;
  let bobPhase = 0;
  let footstepCD = 0;
  let roundBannerTimer = null;

  const raycaster = new THREE.Raycaster();
  const tracers = [];

  function spawnTracer(start, end, color = 0xffe484, thick = false) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: thick ? 0.92 : 0.72 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    tracers.push({ line, life: thick ? 0.14 : 0.07 });
  }

  function hasLineOfSight(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    if (dist < 0.001) return true;
    dir.normalize();
    raycaster.set(from, dir);
    raycaster.far = dist;
    const hits = raycaster.intersectObjects(DS.Map.obstacleMeshes, false);
    return hits.length === 0;
  }

  function setScope(level) {
    player.scopeLevel = level;
    const w = DS.WEAPONS[player.equippedId];
    const targetFov = (w && w.hasScope && level > 0) ? w.zoomFovs[level] : 75;
    if (camera.fov !== targetFov) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }

  function equipWeapon(weaponId) {
    if (!player.alive || !DS.WEAPONS[weaponId]) return;
    const w = DS.WEAPONS[weaponId];
    if (w.type === 'grenade' && (player.grenades[w.grenadeType] || 0) <= 0) return;
    if (player.equippedId === weaponId) return;

    player.lastEquippedId = player.equippedId;
    player.equippedId = weaponId;
    player.reloading = false;
    player.reloadTimer = 0;
    player.pinPulled = false;
    player.inspectTimer = 0;
    player.boltTimer = 0;
    player.pendingRescope = false;
    setScope(0);

    DS.Viewmodels.showWeapon(weaponId);
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  function equipSlot(slotNum) {
    if (slotNum === 1) equipWeapon(player.primaryId);
    else if (slotNum === 2) equipWeapon(player.secondaryId);
    else if (slotNum === 3) equipWeapon('knife');
    else if (slotNum === 4) equipWeapon('he');
    else if (slotNum === 5) equipWeapon('flash');
    else if (slotNum === 6) equipWeapon('smoke');
  }

  function startReload() {
    const w = DS.WEAPONS[player.equippedId];
    if (!player.alive || player.reloading || w.type === 'knife' || w.type === 'grenade') return;
    if (player.ammo[w.id] >= w.magSize || player.reserve[w.id] <= 0) return;
    player.reloading = true;
    player.reloadTimer = w.reloadTime;
    player.pendingRescope = false;
    setScope(0);
    DS.Audio.reload();
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  // ================= 3. 買槍系統 (Buy Menu) =================
  function buyItem(itemKey, rawPrice) {
    if (!state.canBuy || !player.alive) return;
    const price = state.gameMode === 'tdm' ? 0 : rawPrice;
    if (player.money < price) return;

    if (itemKey === 'kevlar') {
      if (player.armor >= 100 && player.helmet) return;
      player.money -= price;
      player.armor = 100;
      player.helmet = true;
    } else if (itemKey === 'he' || itemKey === 'flash' || itemKey === 'smoke') {
      const maxC = DS.WEAPONS[itemKey].maxCarry;
      if (player.grenades[itemKey] >= maxC) return;
      player.money -= price;
      player.grenades[itemKey]++;
    } else if (DS.WEAPONS[itemKey]) {
      const w = DS.WEAPONS[itemKey];
      player.money -= price;
      if (w.slot === 1) player.primaryId = w.id;
      if (w.slot === 2) player.secondaryId = w.id;
      player.ammo[w.id] = w.magSize;
      player.reserve[w.id] = w.reserveMax;
      equipWeapon(w.id);
    }

    DS.Audio.buy();
    DS.HUD.refreshBuyMenu(player, state);
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  function toggleBuyMenu(open) {
    if (!state.gameStarted || !player.alive) return;
    state.buyMenuOpen = open;
    DS.HUD.el.buyMenu.style.display = open ? 'flex' : 'none';
    if (open) {
      DS.HUD.refreshBuyMenu(player, state);
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      renderer.domElement.requestPointerLock();
    }
  }

  // ================= 4. 傷害計算與回合結算 =================
  function checkRoundState() {
    const bots = DS.Bots.bots;
    const aliveBlue = (player.alive ? 1 : 0) + bots.filter(b => b.team === 'blue' && b.alive).length;
    const aliveRed = bots.filter(b => b.team === 'red' && b.alive).length;
    DS.HUD.updateTopBar(state, player, bots);

    if (state.gameMode === 'tdm') {
      if (!state.roundEnding && (state.scoreBlue >= 30 || state.scoreRed >= 30)) {
        state.roundEnding = true;
        const ctWon = state.scoreBlue >= 30;
        DS.Audio.roundWin(ctWon);
        DS.HUD.showBanner(ctWon ? 'Counter-Terrorists Win!' : 'Terrorists Win!', '死鬥目標達成，3 秒後重新開局');
        roundBannerTimer = setTimeout(() => {
          state.scoreBlue = 0;
          state.scoreRed = 0;
          state.roundNumber = 1;
          resetRound(true);
        }, 3200);
      }
      return;
    }

    if (!state.roundEnding && (aliveBlue === 0 || aliveRed === 0)) {
      endRound(aliveRed === 0 ? 'blue' : 'red', aliveRed === 0 ? '敵方全數殲滅' : '藍隊全軍覆沒');
    }
  }

  function endRound(winningTeam, reason) {
    if (state.roundEnding) return;
    state.roundEnding = true;
    const ctWon = winningTeam === 'blue';
    if (ctWon) {
      state.scoreBlue++;
      state.lossStreakBlue = 0;
      player.money = Math.min(16000, player.money + 3250);
    } else {
      state.scoreRed++;
      state.lossStreakBlue = Math.min(4, state.lossStreakBlue + 1);
      const lossBonus = 1400 + (state.lossStreakBlue - 1) * 500;
      player.money = Math.min(16000, player.money + lossBonus);
    }
    DS.Audio.roundWin(ctWon);

    // 計算本場最高輸出 MVP
    const candidates = [
      { name: '你 (Player)', kills: player.kills, dmg: player.damageDealt },
      ...DS.Bots.bots.filter(b => b.team === winningTeam).map(b => ({ name: b.name, kills: b.kills, dmg: b.damageDealt }))
    ].sort((a, b) => b.kills - a.kills || b.dmg - a.dmg);
    const mvp = candidates[0];

    DS.HUD.showBanner(
      ctWon ? 'Counter-Terrorists Win' : 'Terrorists Win',
      `${reason} · MVP: ${mvp.name} (${mvp.kills} 殺)`
    );
    DS.HUD.updateTopBar(state, player, DS.Bots.bots);
    DS.HUD.updateVitalsAndWeapon(player, state);

    roundBannerTimer = setTimeout(() => {
      state.roundNumber++;
      resetRound(false);
    }, 3200);
  }

  function damageEntity(target, rawDmg, attackerName, attackerTeam, weaponLabel, isHead, meta = {}) {
    if (!target.alive) return;

    if (target === player) {
      const armorMitigation = (isHead && player.helmet) || !isHead ? 0.35 : 0;
      const absorbed = Math.min(player.armor, Math.floor(rawDmg * armorMitigation));
      const finalDmg = Math.max(1, rawDmg - absorbed);
      player.armor -= absorbed;
      player.hp -= finalDmg;
      if (meta.attackerObj) meta.attackerObj.damageDealt += finalDmg;

      DS.HUD.showDamage(meta.attackerPos, player.pos, player.yaw);

      if (player.hp <= 0) {
        player.hp = 0;
        player.alive = false;
        player.deaths++;
        player.pinPulled = false;
        setScope(0);
        if (meta.attackerObj) meta.attackerObj.kills++;

        if (state.gameMode === 'tdm') {
          state.scoreRed++;
          player.respawnTimer = 3.0;
        }
        DS.HUD.addKillFeed(attackerName, attackerTeam, '你 (Player)', 'blue', weaponLabel, { isHead });
        checkRoundState();
      }
      DS.HUD.updateVitalsAndWeapon(player, state);
    } else {
      const absorbed = Math.min(target.armor, Math.floor(rawDmg * 0.25));
      target.armor -= absorbed;
      const finalDmg = Math.max(1, rawDmg - absorbed);
      target.hp -= finalDmg;

      if (attackerName === '你 (Player)') {
        player.damageDealt += finalDmg;
      } else if (meta.attackerObj) {
        meta.attackerObj.damageDealt += finalDmg;
      }

      if (target.hp <= 0) {
        target.alive = false;
        target.hp = 0;
        target.deaths++;
        target.mesh.visible = false;
        target.blindMarker.visible = false;

        if (attackerName === '你 (Player)') {
          player.kills++;
          const reward = meta.killReward || 300;
          player.money = Math.min(16000, player.money + reward);
        } else if (meta.attackerObj) {
          meta.attackerObj.kills++;
          meta.attackerObj.money = Math.min(16000, meta.attackerObj.money + 300);
        }

        if (state.gameMode === 'tdm') {
          if (attackerTeam === 'blue') state.scoreBlue++;
          else state.scoreRed++;
          target.respawnTimer = 3.0;
        }
        DS.HUD.addKillFeed(attackerName, attackerTeam, target.name, target.team, weaponLabel, {
          isHead,
          wallbang: meta.wallbang,
          noscope: meta.noscope,
          flashed: target.blindTimer > 0.2
        });
        checkRoundState();
        DS.HUD.updateVitalsAndWeapon(player, state);
      }
    }
  }

  function resetRound(fullReset) {
    if (roundBannerTimer) { clearTimeout(roundBannerTimer); roundBannerTimer = null; }
    DS.Grenades.clearAll(scene);

    if (fullReset) {
      player.primaryId = state.defaultPrimary;
      player.secondaryId = 'usps';
      player.money = state.gameMode === 'tdm' ? 16000 : 5500;
      player.kills = 0;
      player.deaths = 0;
      player.damageDealt = 0;
      state.lossStreakBlue = 0;
      DS.Bots.bots.forEach(b => { b.kills = 0; b.deaths = 0; b.damageDealt = 0; b.money = 4000; });
    }

    player.pos.set(-35, DS.MAP.EYE_STAND, 0);
    player.footY = 0;
    player.velY = 0;
    player.currentEye = DS.MAP.EYE_STAND;
    player.crouching = false;
    player.grounded = true;
    player.yaw = -Math.PI / 2;
    player.pitch = 0;
    player.hp = 100;
    player.armor = 100;
    player.helmet = true;
    player.alive = true;
    player.blindTimer = 0;
    player.reloading = false;
    player.reloadTimer = 0;
    player.fireCooldown = 0;
    player.bloom = 0;
    player.recoilCount = 0;
    player.pinPulled = false;
    player.pendingRescope = false;
    player.boltTimer = 0;
    setScope(0);

    // 補滿彈藥與基礎投擲物（每回合補齊方便體驗戰術）
    Object.keys(player.ammo).forEach(k => {
      player.ammo[k] = DS.WEAPONS[k].magSize;
      player.reserve[k] = DS.WEAPONS[k].reserveMax;
    });
    player.grenades.he = Math.max(player.grenades.he, 1);
    player.grenades.flash = Math.max(player.grenades.flash, 2);
    player.grenades.smoke = Math.max(player.grenades.smoke, 1);

    player.equippedId = player.primaryId;
    DS.Viewmodels.showWeapon(player.equippedId);

    DS.Bots.resetForRound();
    state.roundTimeLeft = DS.MAP.ROUND_TIME;
    state.buyTimeLeft = DS.MAP.BUY_TIME;
    state.canBuy = true;
    state.roundEnding = false;

    DS.HUD.hideBanner();
    DS.HUD.el.spectateBar.style.display = 'none';
    DS.Audio.roundStart();
    DS.HUD.updateTopBar(state, player, DS.Bots.bots);
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  // ================= 5. 玩家射擊與穿牆判定 =================
  function playerShoot(isAltFire = false) {
    const w = DS.WEAPONS[player.equippedId];
    if (!player.alive || player.reloading || player.fireCooldown > 0) return;
    if (w.type === 'grenade') return;

    // AWP 右鍵改為開鏡而非射擊
    if (w.hasScope && isAltFire) {
      const nextScope = (player.scopeLevel + 1) % 3;
      setScope(nextScope);
      DS.Audio.scope();
      DS.HUD.updateVitalsAndWeapon(player, state);
      return;
    }

    if (w.type !== 'knife' && player.ammo[w.id] <= 0) {
      startReload();
      return;
    }

    player.fireCooldown = (w.type === 'knife' && isAltFire) ? w.altFireRate : w.fireRate;
    if (w.type !== 'knife') player.ammo[w.id]--;
    player.inspectTimer = 0;

    const wasScoped = w.hasScope && player.scopeLevel > 0;
    const isNoscope = w.hasScope && !wasScoped;

    DS.Audio.shoot(w.id, 1);
    if (w.type === 'knife') {
      vmSwing = isAltFire ? 1.35 : 0.95;
    } else {
      vmRecoilZ = w.id === 'awp' ? 0.14 : 0.08;
      DS.Viewmodels.triggerMuzzleFlash(w.id);

      // AWP 射擊後自動退鏡拉栓，冷卻結束後自動回鏡 (CS:GO 手感)
      if (w.id === 'awp') {
        player.boltTimer = 1.15;
        player.pendingRescope = wasScoped;
        if (wasScoped) setScope(0);
      }

      // CS:GO 爬升彈道後座力
      player.recoilCount++;
      const yawKick = (Math.random() - 0.5) * w.recoilYaw + Math.sin(player.recoilCount * 0.7) * w.recoilYaw * 0.7;
      player.pitch = Math.min(Math.PI / 2 - 0.05, player.pitch + w.recoilPitch * (player.crouching ? 0.72 : 1));
      player.yaw += yawKick;
      player.bloom = Math.min(0.065, player.bloom + w.recoilPitch * 0.55);
    }

    // 計算移動與蹲下對彈道擴散的影響
    const horizMoving = (keys['KeyW'] || keys['KeyS'] || keys['KeyA'] || keys['KeyD']);
    const walking = keys['ShiftLeft'] || keys['ShiftRight'];
    let spread = w.baseSpread + player.bloom;
    if (isNoscope) spread = w.unscopedSpread;
    if (horizMoving && !walking) spread += w.moveSpread * (player.crouching ? 0.45 : 1.0);
    if (!player.grounded) spread += 0.06;
    if (player.crouching && !horizMoving) spread *= 0.45;

    const dir = new THREE.Vector3(0, 0, -1);
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
    }
    dir.applyQuaternion(camera.quaternion).normalize();

    raycaster.set(camera.position, dir);
    raycaster.far = w.range;

    // 1. 障礙物穿透判定 (木箱可穿牆，鋼製貨櫃不可穿透)
    const wallHits = raycaster.intersectObjects(DS.Map.obstacleMeshes, false);
    let maxBulletDist = w.range;
    let wallbang = false;
    let penMul = 1.0;

    for (const wh of wallHits) {
      if (wh.object.userData && wh.object.userData.penetrable && w.wallPen > 0) {
        wallbang = true;
        penMul *= w.wallPen;
      } else {
        maxBulletDist = wh.distance;
        break;
      }
    }

    // 2. 敵人命中判定
    const activeEnemyMeshes = DS.Bots.hitMeshes.filter(m => m.userData.bot.alive && m.userData.bot.team === 'red');
    const enemyHits = raycaster.intersectObjects(activeEnemyMeshes, false);

    let hitPoint = camera.position.clone().addScaledVector(dir, maxBulletDist);
    if (enemyHits.length > 0 && enemyHits[0].distance < maxBulletDist) {
      const hit = enemyHits[0];
      hitPoint = hit.point;
      const { bot, zone } = hit.object.userData;
      const isHead = zone === 'head';

      let baseDmg = isHead ? w.dmgHead : w.dmgBody;
      if (w.type === 'knife' && isAltFire && !isHead) baseDmg = w.dmgAlt;
      if (zone === 'legs') baseDmg = Math.round(baseDmg * 0.78);
      const finalDmg = Math.round(baseDmg * penMul);

      DS.HUD.showHitmarker(isHead);
      if (isHead) DS.Audio.headshot();
      else DS.Audio.hit();

      damageEntity(bot, finalDmg, '你 (Player)', 'blue', w.shortName, isHead, {
        wallbang,
        noscope: isNoscope,
        killReward: w.killReward
      });
    }

    if (w.type !== 'knife') {
      const muzzleOffset = new THREE.Vector3(wasScoped ? 0 : 0.18, -0.14, -0.45).applyQuaternion(camera.quaternion);
      const startPos = camera.position.clone().add(muzzleOffset);
      spawnTracer(startPos, hitPoint, w.id === 'awp' ? 0xfff7c2 : 0xffe484, w.id === 'awp');
    }
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  function releaseGrenade() {
    if (!player.pinPulled || !player.alive) return;
    player.pinPulled = false;
    const w = DS.WEAPONS[player.equippedId];
    if (!w || w.type !== 'grenade') return;

    const gType = w.grenadeType;
    if ((player.grenades[gType] || 0) <= 0) return;

    player.grenades[gType]--;
    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const spawnOrigin = camera.position.clone().addScaledVector(lookDir, 0.7);

    DS.Grenades.spawn(scene, {
      type: gType,
      origin: spawnOrigin,
      dir: lookDir,
      ownerName: '你 (Player)',
      ownerTeam: 'blue',
      isPlayer: true,
      power: player.throwPower
    });

    // 擲出後自動切回上一把槍
    if (player.grenades[gType] <= 0) {
      const fallback = DS.WEAPONS[player.lastEquippedId] && DS.WEAPONS[player.lastEquippedId].type !== 'grenade'
        ? player.lastEquippedId
        : player.primaryId;
      setTimeout(() => {
        if (player.alive && player.equippedId === w.id) equipWeapon(fallback);
      }, 220);
    }
    DS.HUD.updateVitalsAndWeapon(player, state);
  }

  // ================= 6. UI 與輸入事件 =================
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.gameMode = btn.dataset.mode;
    });
  });

  document.querySelectorAll('.loadout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.loadout-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.defaultPrimary = btn.dataset.weapon;
    });
  });

  document.getElementById('crosshair-select').addEventListener('change', e => {
    state.crosshairStyle = e.target.value;
  });

  document.getElementById('sens-slider').addEventListener('input', e => {
    state.sensitivity = Number(e.target.value);
    document.getElementById('sens-val').textContent = `${state.sensitivity.toFixed(1)}x`;
  });

  document.getElementById('start-btn').addEventListener('click', () => {
    DS.Audio.ensure();
    if (!state.gameStarted) {
      DS.Bots.init(scene);
      state.scoreBlue = 0;
      state.scoreRed = 0;
      state.roundNumber = 1;
      resetRound(true);
      state.gameStarted = true;
    } else if (player.primaryId !== state.defaultPrimary && state.roundNumber === 1) {
      player.primaryId = state.defaultPrimary;
      equipWeapon(player.primaryId);
    }
    state.buyMenuOpen = false;
    DS.HUD.el.buyMenu.style.display = 'none';
    if (renderer.domElement.requestPointerLock) {
      renderer.domElement.requestPointerLock();
    }
  });

  document.querySelectorAll('.buy-item').forEach(btn => {
    btn.addEventListener('click', () => {
      buyItem(btn.dataset.buy, Number(btn.dataset.price));
    });
  });

  document.getElementById('close-buy-btn').addEventListener('click', () => {
    toggleBuyMenu(false);
  });

  document.addEventListener('contextmenu', e => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    state.isLocked = document.pointerLockElement === renderer.domElement;
    if (state.isLocked) {
      DS.HUD.el.overlay.style.display = 'none';
      DS.HUD.el.buyMenu.style.display = 'none';
      DS.HUD.el.hud.style.display = 'block';
      state.buyMenuOpen = false;
    } else if (state.buyMenuOpen) {
      DS.HUD.el.overlay.style.display = 'none';
      DS.HUD.el.hud.style.display = 'block';
    } else {
      DS.HUD.el.overlay.style.display = 'flex';
      DS.HUD.el.hud.style.display = 'none';
      DS.HUD.el.scoreboardModal.style.display = 'none';
      leftMouseDown = false;
      player.pinPulled = false;
    }
  });

  document.addEventListener('mousemove', e => {
    if (!state.isLocked || !player.alive) return;
    const zoomScale = player.scopeLevel === 2 ? 0.22 : (player.scopeLevel === 1 ? 0.48 : 1.0);
    const sens = 0.0021 * state.sensitivity * zoomScale;
    player.yaw -= e.movementX * sens;
    player.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, player.pitch - e.movementY * sens));
  });

  document.addEventListener('mousedown', e => {
    if (!state.isLocked) return;
    if (!player.alive && state.gameMode === 'round') {
      if (e.button === 0) player.spectateIdx++;
      return;
    }

    const w = DS.WEAPONS[player.equippedId];
    if (w.type === 'grenade') {
      if (e.button === 0 || e.button === 2) {
        if ((player.grenades[w.grenadeType] || 0) > 0) {
          player.pinPulled = true;
          player.throwPower = e.button === 0 ? 18.5 : 9.2;
          DS.Audio.pinPull();
        }
      }
      return;
    }

    if (e.button === 0) {
      leftMouseDown = true;
      playerShoot(false);
    } else if (e.button === 2) {
      playerShoot(true);
    }
  });

  document.addEventListener('mouseup', e => {
    if (e.button === 0) leftMouseDown = false;
    if ((e.button === 0 || e.button === 2) && player.pinPulled) {
      releaseGrenade();
    }
  });

  document.addEventListener('keydown', e => {
    keys[e.code] = true;

    if (e.code === 'Tab' && state.gameStarted && !state.buyMenuOpen) {
      e.preventDefault();
      DS.HUD.renderScoreboard(player, DS.Bots.bots);
      DS.HUD.el.scoreboardModal.style.display = 'flex';
      return;
    }

    if (e.code === 'KeyB' && state.gameStarted) {
      e.preventDefault();
      if (state.buyMenuOpen) toggleBuyMenu(false);
      else if (state.isLocked) toggleBuyMenu(true);
      return;
    }

    if (e.code === 'Escape' && state.buyMenuOpen) {
      toggleBuyMenu(false);
      return;
    }

    if (!state.isLocked) return;
    if (e.code === 'Digit1') equipSlot(1);
    if (e.code === 'Digit2') equipSlot(2);
    if (e.code === 'Digit3') equipSlot(3);
    if (e.code === 'Digit4') equipSlot(4);
    if (e.code === 'Digit5') equipSlot(5);
    if (e.code === 'Digit6') equipSlot(6);
    if (e.code === 'KeyR') startReload();
    if (e.code === 'KeyQ') equipWeapon(player.lastEquippedId);
    if (e.code === 'KeyF' && player.alive && player.scopeLevel === 0 && !player.reloading) {
      player.inspectTimer = 2.2;
    }
    if (e.code === 'Space' && !player.alive && state.gameMode === 'round') {
      player.spectateIdx++;
    }
  });

  document.addEventListener('keyup', e => {
    keys[e.code] = false;
    if (e.code === 'Tab') {
      DS.HUD.el.scoreboardModal.style.display = 'none';
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ================= 7. 主遊戲迴圈 =================
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    DS.Map.updateWaves(elapsed);

    if (state.isLocked) {
      // 回合計時器與買槍時限
      if (state.gameMode === 'round' && !state.roundEnding) {
        state.roundTimeLeft = Math.max(0, state.roundTimeLeft - dt);
        state.buyTimeLeft = Math.max(0, state.buyTimeLeft - dt);
        state.canBuy = state.buyTimeLeft > 0;
        if (state.roundTimeLeft <= 0) {
          endRound('blue', '時間到！藍隊成功守住貨櫃碼頭');
        }
      } else if (state.gameMode === 'tdm') {
        state.canBuy = true;
      }

      // 更新子彈軌跡
      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) {
          scene.remove(tracers[i].line);
          tracers.splice(i, 1);
        }
      }

      // 更新投擲物物理、HE爆炸、閃光致盲與煙霧
      DS.Grenades.update(dt, scene, {
        player,
        camera,
        bots: DS.Bots.bots,
        raycaster,
        damageEntity,
        onBlindPlayer: dur => { player.blindTimer = Math.max(player.blindTimer, dur); },
        onShakeCamera: amp => { player.shakeTimer = 0.35; player.shakeIntensity = amp; }
      });

      if (player.blindTimer > 0) {
        player.blindTimer = Math.max(0, player.blindTimer - dt);
      }
      DS.HUD.updateFlashOverlay(player.blindTimer);

      let horizSpeed = 0;
      if (player.alive) {
        const w = DS.WEAPONS[player.equippedId];
        player.crouching = Boolean(keys['ControlLeft'] || keys['ControlRight'] || keys['KeyC']);
        const targetEye = player.crouching ? DS.MAP.EYE_CROUCH : DS.MAP.EYE_STAND;
        player.currentEye = THREE.MathUtils.lerp(player.currentEye, targetEye, Math.min(1, dt * 14));

        const walking = Boolean(keys['ShiftLeft'] || keys['ShiftRight']);
        let moveSpeed = w.moveSpeed || 6.5;
        if (player.scopeLevel > 0 && w.scopedSpeed) moveSpeed = w.scopedSpeed;
        else if (player.crouching) moveSpeed = 3.2;
        else if (walking) moveSpeed = 3.5;

        const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        const move = new THREE.Vector3();
        if (keys['KeyW']) move.add(forward);
        if (keys['KeyS']) move.sub(forward);
        if (keys['KeyD']) move.add(right);
        if (keys['KeyA']) move.sub(right);

        if (move.lengthSq() > 0) {
          move.normalize().multiplyScalar(moveSpeed * dt);
          player.pos.x += move.x;
          player.pos.z += move.z;
          horizSpeed = moveSpeed;
          bobPhase += dt * (moveSpeed > 5 ? 11 : 6);

          if (!walking && !player.crouching && player.grounded) {
            footstepCD -= dt;
            if (footstepCD <= 0) {
              footstepCD = 0.36;
              DS.Audio.footstep(0.055);
            }
          }
        }

        // 跳躍與重力（支援跳上木箱頂部）
        if (keys['Space'] && player.grounded) {
          player.velY = 6.5;
          player.grounded = false;
        }
        player.velY -= 18.0 * dt;
        player.footY += player.velY * dt;

        const groundY = DS.Map.resolvePlayerCollisions(player.pos, DS.MAP.PLAYER_RADIUS, player.currentEye, player.footY);
        if (player.footY <= groundY) {
          player.footY = groundY;
          player.velY = 0;
          player.grounded = true;
        } else if (player.footY > groundY + 0.05) {
          player.grounded = false;
        }
        player.pos.y = player.footY + player.currentEye;

        // 相機與爆炸震動
        camera.position.copy(player.pos);
        if (player.shakeTimer > 0) {
          player.shakeTimer -= dt;
          camera.position.x += (Math.random() - 0.5) * player.shakeIntensity;
          camera.position.y += (Math.random() - 0.5) * player.shakeIntensity;
        }
        camera.rotation.order = 'YXZ';
        camera.rotation.y = player.yaw;
        camera.rotation.x = player.pitch;

        // 射擊冷卻、連發與 AWP 拉栓自動回鏡
        if (player.fireCooldown > 0) {
          player.fireCooldown = Math.max(0, player.fireCooldown - dt);
          if (player.fireCooldown === 0 && player.pendingRescope && player.equippedId === 'awp' && !player.reloading) {
            player.pendingRescope = false;
            setScope(1);
            DS.Audio.scope();
          }
        }
        if (leftMouseDown && w.auto) playerShoot(false);

        if (player.reloading) {
          player.reloadTimer -= dt;
          if (player.reloadTimer <= 0) {
            const need = w.magSize - player.ammo[w.id];
            const take = Math.min(need, player.reserve[w.id]);
            player.ammo[w.id] += take;
            player.reserve[w.id] -= take;
            player.reloading = false;
            DS.HUD.updateVitalsAndWeapon(player, state);
          }
        }

        // 後座力恢復與 Viewmodel 動畫
        player.bloom = Math.max(0, player.bloom - dt * 0.09);
        if (!leftMouseDown) player.recoilCount = Math.max(0, player.recoilCount - dt * 14);
        vmRecoilZ = Math.max(0, vmRecoilZ - dt * 0.45);
        vmSwing = Math.max(0, vmSwing - dt * 3.5);
        if (player.inspectTimer > 0) player.inspectTimer = Math.max(0, player.inspectTimer - dt);
        if (player.boltTimer > 0) player.boltTimer = Math.max(0, player.boltTimer - dt);

        DS.Viewmodels.updateTransform({
          visible: player.scopeLevel === 0,
          bobPhase,
          isMoving: horizSpeed > 0.2 && player.grounded,
          reloading: player.reloading,
          reloadProgress: player.reloading ? 1 - player.reloadTimer / w.reloadTime : 0,
          recoilZ: vmRecoilZ,
          swing: vmSwing,
          inspectTimer: player.inspectTimer,
          boltTimer: player.boltTimer,
          pinPulled: player.pinPulled
        });

        DS.HUD.updateProgress(player);
        DS.HUD.updateCrosshairAndScope(player, horizSpeed, state.crosshairStyle);
      } else {
        DS.Viewmodels.updateTransform({ visible: false });
        DS.HUD.updateCrosshairAndScope(player, 0, state.crosshairStyle);
        if (state.gameMode === 'tdm') {
          player.respawnTimer -= dt;
          DS.HUD.el.spectateBar.style.display = 'block';
          DS.HUD.el.spectateBar.textContent = `陣亡！將於 ${Math.max(0, player.respawnTimer).toFixed(1)} 秒後復活...`;
          if (player.respawnTimer <= 0) {
            player.alive = true;
            player.hp = 100;
            player.armor = 100;
            player.pos.set(-35, DS.MAP.EYE_STAND, (Math.random() - 0.5) * 24);
            player.footY = 0;
            player.ammo[player.primaryId] = DS.WEAPONS[player.primaryId].magSize;
            player.grenades = { he: 1, flash: 2, smoke: 1 };
            DS.HUD.el.spectateBar.style.display = 'none';
            equipWeapon(player.primaryId);
          }
        } else {
          const aliveAllies = DS.Bots.bots.filter(b => b.team === 'blue' && b.alive);
          if (aliveAllies.length > 0) {
            const targetBot = aliveAllies[player.spectateIdx % aliveAllies.length];
            DS.HUD.el.spectateBar.style.display = 'block';
            DS.HUD.el.spectateBar.textContent = `觀戰隊友：${targetBot.name} (HP ${Math.ceil(targetBot.hp)}) — 左鍵切換視角`;
            const camPos = targetBot.pos.clone().add(new THREE.Vector3(-4.2, 3.4, 3.2));
            camera.position.lerp(camPos, 0.1);
            camera.lookAt(targetBot.pos.x, 1.4, targetBot.pos.z);
          }
        }
      }

      DS.Bots.update(dt, scene, {
        gameMode: state.gameMode,
        player,
        hasLineOfSight,
        spawnTracer,
        damageEntity
      });

      DS.HUD.updateTopBar(state, player, DS.Bots.bots);
      DS.HUD.drawRadar(player, DS.Bots.bots);
    }

    renderer.render(scene, camera);
  }

  animate();
})();
