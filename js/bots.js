/* ==========================================================================
   bots.js — 5v5 AI 隊友與敵人系統 (含戰績統計、閃光致盲反應、煙霧視線遮擋與戰術投彈)
   ========================================================================== */
window.DS = window.DS || {};

DS.Bots = (() => {
  const bots = [];
  const hitMeshes = [];
  const BLUE_NAMES = ['CT_Alpha', 'CT_Bravo', 'CT_Delta', 'CT_Echo'];
  const RED_NAMES = ['T_Viper', 'T_Kobra', 'T_Reaper', 'T_Ghost', 'T_Jackal'];

  function createBotMesh(team, weaponId) {
    const group = new THREE.Group();
    const bodyColor = team === 'blue' ? 0x2a66ad : 0xb3382c;
    const legsColor = team === 'blue' ? 0x183457 : 0x56201a;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.06, 0.42),
      new THREE.MeshLambertMaterial({ color: bodyColor })
    );
    body.position.y = 0.94;
    body.castShadow = true;

    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.52, 0.34),
      new THREE.MeshLambertMaterial({ color: legsColor })
    );
    legs.position.y = 0.26;
    legs.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshLambertMaterial({ color: 0xe8be9e })
    );
    head.position.y = 1.68;
    head.castShadow = true;

    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.42),
      new THREE.MeshLambertMaterial({ color: team === 'blue' ? 0x183d6b : 0x2d2f33 })
    );
    helmet.position.y = 1.85;

    // 武器模型 (AWP 使用較長橄欖綠槍管)
    const isAwp = weaponId === 'awp';
    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.10, isAwp ? 1.05 : 0.68),
      new THREE.MeshLambertMaterial({ color: isAwp ? 0x3c5234 : 0x222428 })
    );
    gun.position.set(0.32, 1.15, isAwp ? -0.52 : -0.35);

    // 閃光致盲頭頂提示球 (平時隱藏)
    const blindMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    blindMarker.position.set(0, 2.22, 0);
    blindMarker.visible = false;

    group.add(legs, body, head, helmet, gun, blindMarker);
    return { group, body, head, legs, blindMarker };
  }

  function init(scene) {
    bots.forEach(b => scene.remove(b.mesh));
    bots.length = 0;
    hitMeshes.length = 0;

    const lanes = [-15, -6, 0, 6, 15];
    BLUE_NAMES.forEach((name, idx) => {
      const weaponId = idx === 3 ? 'awp' : 'm4a4';
      const parts = createBotMesh('blue', weaponId);
      scene.add(parts.group);
      const bot = {
        id: 'b_' + idx,
        name,
        team: 'blue',
        weaponId,
        pos: new THREE.Vector3(-34, 0, lanes[idx + 1]),
        hp: 100,
        armor: 100,
        alive: true,
        laneZ: lanes[(idx + 1) % lanes.length],
        fireCD: 0.6,
        strafeDir: 1,
        strafeTimer: 1,
        respawnTimer: 0,
        blindTimer: 0,
        grenadeCD: 6 + Math.random() * 6,
        spotted: false,
        kills: 0,
        deaths: 0,
        damageDealt: 0,
        money: 4000,
        mesh: parts.group,
        bodyMesh: parts.body,
        headMesh: parts.head,
        legsMesh: parts.legs,
        blindMarker: parts.blindMarker
      };
      parts.body.userData = { bot, zone: 'body' };
      parts.legs.userData = { bot, zone: 'legs' };
      parts.head.userData = { bot, zone: 'head' };
      hitMeshes.push(parts.body, parts.legs, parts.head);
      bots.push(bot);
    });

    RED_NAMES.forEach((name, idx) => {
      const weaponId = idx === 4 ? 'awp' : 'ak47';
      const parts = createBotMesh('red', weaponId);
      scene.add(parts.group);
      const bot = {
        id: 'r_' + idx,
        name,
        team: 'red',
        weaponId,
        pos: new THREE.Vector3(34, 0, lanes[idx]),
        hp: 100,
        armor: 100,
        alive: true,
        laneZ: lanes[idx],
        fireCD: 0.7,
        strafeDir: -1,
        strafeTimer: 1,
        respawnTimer: 0,
        blindTimer: 0,
        grenadeCD: 7 + Math.random() * 8,
        spotted: false,
        kills: 0,
        deaths: 0,
        damageDealt: 0,
        money: 4000,
        mesh: parts.group,
        bodyMesh: parts.body,
        headMesh: parts.head,
        legsMesh: parts.legs,
        blindMarker: parts.blindMarker
      };
      parts.body.userData = { bot, zone: 'body' };
      parts.legs.userData = { bot, zone: 'legs' };
      parts.head.userData = { bot, zone: 'head' };
      hitMeshes.push(parts.body, parts.legs, parts.head);
      bots.push(bot);
    });
  }

  function resetForRound() {
    const lanes = [-15, -6, 0, 6, 15];
    let bi = 0, ri = 0;
    bots.forEach(b => {
      const z = b.team === 'blue' ? lanes[(bi++ + 1) % 5] : lanes[ri++ % 5];
      b.pos.set(b.team === 'blue' ? -34 : 34, 0, z);
      b.laneZ = [-15, 0, 15][Math.floor(Math.random() * 3)];
      b.hp = 100;
      b.armor = 100;
      b.alive = true;
      b.respawnTimer = 0;
      b.blindTimer = 0;
      b.grenadeCD = 5 + Math.random() * 7;
      b.spotted = false;
      b.blindMarker.visible = false;
      b.mesh.visible = true;
      b.mesh.position.copy(b.pos);
    });
  }

  function update(dt, scene, context) {
    const {
      gameMode,
      player,
      hasLineOfSight,
      spawnTracer,
      damageEntity
    } = context;

    bots.forEach(bot => {
      if (!bot.alive) {
        if (gameMode === 'tdm') {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            bot.alive = true;
            bot.hp = 100;
            bot.armor = 100;
            bot.blindTimer = 0;
            bot.pos.set(bot.team === 'blue' ? -34 : 34, 0, (Math.random() - 0.5) * 28);
            bot.mesh.visible = true;
            bot.mesh.position.copy(bot.pos);
          }
        }
        return;
      }

      // 處理閃光致盲狀態
      if (bot.blindTimer > 0) {
        bot.blindTimer = Math.max(0, bot.blindTimer - dt);
        bot.blindMarker.visible = true;
        bot.blindMarker.rotation.y += dt * 7;
      } else {
        bot.blindMarker.visible = false;
      }

      // 檢測自己是否進入玩家視線（供雷達標記）
      if (bot.team === 'red' && player.alive) {
        const botEye = new THREE.Vector3(bot.pos.x, 1.55, bot.pos.z);
        const blocked = DS.Grenades.isBlockedBySmoke(player.pos, botEye);
        bot.spotted = !blocked && hasLineOfSight(player.pos, botEye);
      } else {
        bot.spotted = false;
      }

      // 若處於閃光全盲狀態：胡亂移動且無法準確瞄準
      if (bot.blindTimer > 0.35) {
        bot.mesh.rotation.y += dt * 2.4 * bot.strafeDir;
        bot.pos.x += Math.sin(bot.mesh.rotation.y) * 2.4 * dt;
        bot.pos.z += Math.cos(bot.mesh.rotation.y) * 2.4 * dt;
        DS.Map.resolveBotCollisions(bot.pos, 0.52);
        bot.mesh.position.copy(bot.pos);
        return;
      }

      // 尋找最近可視敵方目標（會被煙霧與貨櫃遮擋）
      const enemies = [];
      if (bot.team === 'red' && player.alive) {
        enemies.push({ entity: player, pos: player.pos.clone() });
      }
      bots.forEach(other => {
        if (other.alive && other.team !== bot.team) {
          enemies.push({ entity: other, pos: new THREE.Vector3(other.pos.x, 1.48, other.pos.z) });
        }
      });

      let target = null;
      let bestDist = Infinity;
      const botEye = new THREE.Vector3(bot.pos.x, 1.52, bot.pos.z);

      for (const e of enemies) {
        const d = botEye.distanceTo(e.pos);
        if (d < bestDist && !DS.Grenades.isBlockedBySmoke(botEye, e.pos) && hasLineOfSight(botEye, e.pos)) {
          bestDist = d;
          target = e;
        }
      }

      bot.fireCD -= dt;
      bot.strafeTimer -= dt;
      bot.grenadeCD -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir = Math.random() > 0.5 ? 1 : -1;
        bot.strafeTimer = 1.0 + Math.random() * 1.4;
      }

      const speed = bot.weaponId === 'awp' ? 4.0 : 4.7;
      if (target && bestDist < 58) {
        const dx = target.pos.x - bot.pos.x;
        const dz = target.pos.z - bot.pos.z;
        const angle = Math.atan2(dx, dz);
        bot.mesh.rotation.y = angle + Math.PI;

        // 偶爾對敵人投擲閃光彈或手榴彈
        if (bot.grenadeCD <= 0 && bestDist > 12 && bestDist < 28 && Math.random() < 0.35) {
          bot.grenadeCD = 16;
          const throwDir = new THREE.Vector3(dx, 2.5, dz).normalize();
          DS.Grenades.spawn(scene, {
            type: Math.random() < 0.5 ? 'flash' : 'he',
            origin: botEye.clone(),
            dir: throwDir,
            ownerName: bot.name,
            ownerTeam: bot.team,
            isPlayer: false,
            power: 16.5
          });
        }

        // 橫移走位（AWP 手會停下架槍）
        if (bot.weaponId !== 'awp' || bot.fireCD < 0.8) {
          const perpX = -Math.sin(angle + Math.PI / 2) * bot.strafeDir;
          const perpZ = -Math.cos(angle + Math.PI / 2) * bot.strafeDir;
          bot.pos.x += perpX * speed * 0.55 * dt;
          bot.pos.z += perpZ * speed * 0.55 * dt;
        }

        if (bot.fireCD <= 0) {
          const isAwp = bot.weaponId === 'awp';
          bot.fireCD = isAwp ? (1.55 + Math.random() * 0.45) : (0.32 + Math.random() * 0.28);

          const distToPlayer = bot.pos.distanceTo(player.pos);
          if (distToPlayer < 50) {
            DS.Audio.shoot(bot.weaponId, Math.max(0.10, 0.48 - distToPlayer / 95));
          }

          const aimSpread = isAwp ? 0.04 : 0.14;
          const endPos = target.pos.clone().add(new THREE.Vector3(
            (Math.random() - 0.5) * bestDist * aimSpread,
            (Math.random() - 0.5) * bestDist * aimSpread * 0.45,
            (Math.random() - 0.5) * bestDist * aimSpread
          ));
          spawnTracer(botEye, endPos, isAwp ? 0xfff5b8 : (bot.team === 'blue' ? 0x80c8ff : 0xff9466));

          const baseHit = isAwp ? 0.42 : 0.46;
          const hitChance = Math.max(0.12, baseHit - bestDist * 0.006);
          if (Math.random() < hitChance) {
            const isHead = Math.random() < 0.12;
            const wSpec = DS.WEAPONS[bot.weaponId];
            const dmg = isAwp ? (isHead ? 120 : 65) : (isHead ? 38 : 15);
            damageEntity(target.entity, dmg, bot.name, bot.team, wSpec.shortName, isHead, {
              attackerObj: bot,
              attackerPos: botEye
            });
          }
        }
      } else {
        // 沿三路戰術推進
        const goalX = bot.team === 'blue' ? 28 : -28;
        const dirX = goalX - bot.pos.x;
        const dirZ = bot.laneZ - bot.pos.z;
        const len = Math.hypot(dirX, dirZ) || 1;
        if (len < 3) bot.laneZ = [-15, 0, 15][Math.floor(Math.random() * 3)];
        bot.pos.x += (dirX / len) * speed * dt;
        bot.pos.z += (dirZ / len) * speed * dt;
        bot.mesh.rotation.y = Math.atan2(dirX, dirZ) + Math.PI;
      }

      DS.Map.resolveBotCollisions(bot.pos, 0.52);
      bot.mesh.position.copy(bot.pos);
    });
  }

  return {
    bots,
    hitMeshes,
    init,
    resetForRound,
    update
  };
})();
