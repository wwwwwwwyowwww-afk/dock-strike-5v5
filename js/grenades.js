/* ==========================================================================
   grenades.js — 手榴彈 (HE)、閃光彈 (Flashbang) 與煙霧彈 (Smoke) 3D 物理與判定系統
   ========================================================================== */
window.DS = window.DS || {};

DS.Grenades = (() => {
  const active = [];     // 飛行中或等待引爆的投擲物
  const smokes = [];     // 作用中的煙霧雲
  const blasts = [];     // 爆炸光球動畫
  const RADIUS = 0.14;   // 投擲物碰撞半徑
  const GRAVITY = 18.5;

  function createMesh(type) {
    const color = type === 'he' ? 0x456339 : (type === 'flash' ? 0xaab6c4 : 0x5d6770);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 10, 8),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.castShadow = true;
    return mesh;
  }

  // 投擲入口：throwPower = 18.5 (左鍵遠投) 或 9.2 (右鍵輕拋)
  function spawn(scene, { type, origin, dir, ownerName, ownerTeam, isPlayer, power }) {
    const mesh = createMesh(type);
    mesh.position.copy(origin);
    scene.add(mesh);

    const vel = dir.clone().normalize().multiplyScalar(power);
    vel.y += power > 12 ? 3.2 : 2.1; // 輕微拋物線仰角

    const fuse = type === 'he' ? 1.6 : (type === 'flash' ? 1.45 : 1.5);
    active.push({
      type,
      pos: origin.clone(),
      vel,
      mesh,
      fuse,
      ownerName,
      ownerTeam,
      isPlayer,
      bounced: false
    });
  }

  // 子步進 3D AABB 彈性碰撞（撞到貨櫃牆壁或頂部會反彈，不會穿牆）
  function stepPhysics(g, dt, playerPos) {
    const steps = 3;
    const subDt = dt / steps;
    const W2 = DS.MAP.W / 2 - RADIUS;
    const D2 = DS.MAP.D / 2 - RADIUS;

    for (let s = 0; s < steps; s++) {
      g.vel.y -= GRAVITY * subDt;
      const prev = g.pos.clone();
      g.pos.addScaledVector(g.vel, subDt);

      // 地面反彈
      if (g.pos.y < RADIUS) {
        g.pos.y = RADIUS;
        if (Math.abs(g.vel.y) > 1.8) {
          g.vel.y = -g.vel.y * 0.45;
          g.vel.x *= 0.72;
          g.vel.z *= 0.72;
          triggerBounceAudio(g.pos, playerPos);
        } else {
          g.vel.y = 0;
          g.vel.multiplyScalar(0.85);
        }
      }

      // 地圖邊界空氣牆反彈
      if (g.pos.x < -W2 || g.pos.x > W2) {
        g.pos.x = THREE.MathUtils.clamp(g.pos.x, -W2, W2);
        g.vel.x = -g.vel.x * 0.55;
      }
      if (g.pos.z < -D2 || g.pos.z > D2) {
        g.pos.z = THREE.MathUtils.clamp(g.pos.z, -D2, D2);
        g.vel.z = -g.vel.z * 0.55;
      }

      // 貨櫃與木箱 3D AABB 反彈
      for (const box of DS.Map.colliders) {
        const cx = THREE.MathUtils.clamp(g.pos.x, box.minX, box.maxX);
        const cy = THREE.MathUtils.clamp(g.pos.y, box.minY, box.maxY);
        const cz = THREE.MathUtils.clamp(g.pos.z, box.minZ, box.maxZ);
        const dx = g.pos.x - cx;
        const dy = g.pos.y - cy;
        const dz = g.pos.z - cz;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < RADIUS * RADIUS) {
          // 找出穿入最淺的軸向作為法向量進行反射
          const penX = Math.min(Math.abs(prev.x - box.minX), Math.abs(box.maxX - prev.x));
          const penY = Math.min(Math.abs(prev.y - box.minY), Math.abs(box.maxY - prev.y));
          const penZ = Math.min(Math.abs(prev.z - box.minZ), Math.abs(box.maxZ - prev.z));

          if (penY <= penX && penY <= penZ) {
            g.pos.y = prev.y >= box.maxY ? box.maxY + RADIUS : box.minY - RADIUS;
            g.vel.y = -g.vel.y * 0.48;
            g.vel.x *= 0.78;
            g.vel.z *= 0.78;
          } else if (penX <= penZ) {
            g.pos.x = prev.x < (box.minX + box.maxX) / 2 ? box.minX - RADIUS : box.maxX + RADIUS;
            g.vel.x = -g.vel.x * 0.58;
          } else {
            g.pos.z = prev.z < (box.minZ + box.maxZ) / 2 ? box.minZ - RADIUS : box.maxZ + RADIUS;
            g.vel.z = -g.vel.z * 0.58;
          }
          if (g.vel.length() > 2.5) triggerBounceAudio(g.pos, playerPos);
        }
      }
    }
    g.mesh.position.copy(g.pos);
    g.mesh.rotation.x += g.vel.z * dt * 2;
    g.mesh.rotation.z -= g.vel.x * dt * 2;
  }

  function triggerBounceAudio(pos, playerPos) {
    const d = pos.distanceTo(playerPos);
    if (d < 36) DS.Audio.grenadeBounce(Math.max(0.1, 1 - d / 36));
  }

  function detonate(scene, g, context) {
    const { player, camera, bots, raycaster, damageEntity, onBlindPlayer, onShakeCamera } = context;

    if (g.type === 'he') {
      // 1. 爆炸音效與震動
      const distPlayer = g.pos.distanceTo(player.pos);
      DS.Audio.explosion(Math.max(0.2, 1 - distPlayer / 45));
      if (distPlayer < 16) onShakeCamera((1 - distPlayer / 16) * 0.35);

      // 2. 3D 火球光效
      const blastMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xff8a2b, transparent: true, opacity: 0.9 })
      );
      blastMesh.position.copy(g.pos);
      scene.add(blastMesh);
      blasts.push({ mesh: blastMesh, life: 0.32, maxLife: 0.32, maxScale: 6.5 });

      // 3. 距離衰減 + 掩體視線傷害判定
      const maxRadius = 9.5;
      const applyBlastDamage = (target, targetEye) => {
        const d = g.pos.distanceTo(targetEye);
        if (d > maxRadius) return;

        // 檢查爆炸中心與目標之間是否被鋼製貨櫃擋住
        const dir = targetEye.clone().sub(g.pos).normalize();
        raycaster.set(g.pos, dir);
        raycaster.far = d;
        const hits = raycaster.intersectObjects(DS.Map.obstacleMeshes, false);
        let coverFactor = 1.0;
        if (hits.length > 0) {
          coverFactor = hits[0].object.userData.penetrable ? 0.55 : 0.12;
        }
        const falloff = Math.max(0, 1 - d / maxRadius);
        const dmg = Math.round(98 * falloff * coverFactor);
        if (dmg > 2) {
          damageEntity(target, dmg, g.ownerName, g.ownerTeam, 'HE Grenade', false, {
            attackerPos: g.pos,
            isExplosive: true
          });
        }
      };

      if (player.alive) {
        applyBlastDamage(player, player.pos);
      }
      bots.forEach(b => {
        if (b.alive) {
          applyBlastDamage(b, new THREE.Vector3(b.pos.x, 1.3, b.pos.z));
        }
      });
    } else if (g.type === 'flash') {
      // 1. 閃光爆裂光球
      const flashSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 })
      );
      flashSphere.position.copy(g.pos);
      scene.add(flashSphere);
      blasts.push({ mesh: flashSphere, life: 0.22, maxLife: 0.22, maxScale: 4.5 });

      // 2. 玩家視角 Dot Product + 視線遮擋致盲計算
      const maxFlashRange = 36;
      const distP = g.pos.distanceTo(camera.position);
      let playerIntensity = 0.15;

      if (distP < maxFlashRange) {
        const dirToFlash = g.pos.clone().sub(camera.position);
        const dist = dirToFlash.length();
        dirToFlash.normalize();
        raycaster.set(camera.position, dirToFlash);
        raycaster.far = dist;
        const wallHits = raycaster.intersectObjects(DS.Map.obstacleMeshes, false);

        if (wallHits.length === 0) {
          const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
          const dot = lookDir.dot(dirToFlash); // 1 = 直視閃光, -1 = 完全背對
          const distFactor = Math.max(0.25, 1 - dist / maxFlashRange);

          if (dot > 0.35) {
            playerIntensity = 1.0 * distFactor;        // 全盲 3.2s
          } else if (dot > -0.25) {
            playerIntensity = 0.55 * distFactor;       // 餘光致盲
          } else {
            playerIntensity = 0.22 * distFactor;       // 成功背對閃光 (Turn away)
          }
          onBlindPlayer(playerIntensity * 3.2);
        }
      }
      DS.Audio.flashbang(playerIntensity);

      // 3. 致盲電腦 AI (判斷是否被貨櫃遮擋)
      bots.forEach(b => {
        if (!b.alive) return;
        const botEye = new THREE.Vector3(b.pos.x, 1.55, b.pos.z);
        const d = botEye.distanceTo(g.pos);
        if (d > maxFlashRange) return;
        const dir = g.pos.clone().sub(botEye).normalize();
        raycaster.set(botEye, dir);
        raycaster.far = d;
        const wallHits = raycaster.intersectObjects(DS.Map.obstacleMeshes, false);
        if (wallHits.length === 0) {
          const botForward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.mesh.rotation.y);
          const dot = botForward.dot(dir);
          const blindSec = dot > -0.1 ? 3.8 : 1.3;
          b.blindTimer = Math.max(b.blindTimer, blindSec);
        }
      });
    } else if (g.type === 'smoke') {
      const distP = g.pos.distanceTo(player.pos);
      DS.Audio.smokeHiss(Math.max(0.15, 1 - distP / 40));

      // 生成由多顆半透明球體組成的立體煙霧團
      const cloudGroup = new THREE.Group();
      cloudGroup.position.copy(g.pos);
      const puffs = [];
      const puffMat = new THREE.MeshLambertMaterial({
        color: 0xc2cbd4,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.45 + Math.random() * 0.7, 10, 8), puffMat.clone());
        puff.position.set(
          (Math.random() - 0.5) * 2.5,
          0.6 + Math.random() * 1.4,
          (Math.random() - 0.5) * 2.5
        );
        puff.scale.setScalar(0.2);
        cloudGroup.add(puff);
        puffs.push(puff);
      }
      scene.add(cloudGroup);
      smokes.push({
        pos: g.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
        radius: 3.6,
        group: cloudGroup,
        puffs,
        life: 13.0,
        maxLife: 13.0
      });
    }
  }

  function update(dt, scene, context) {
    for (let i = active.length - 1; i >= 0; i--) {
      const g = active[i];
      stepPhysics(g, dt, context.player.pos);
      g.fuse -= dt;
      if (g.fuse <= 0) {
        detonate(scene, g, context);
        scene.remove(g.mesh);
        active.splice(i, 1);
      }
    }

    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      b.life -= dt;
      if (b.life <= 0) {
        scene.remove(b.mesh);
        blasts.splice(i, 1);
      } else {
        const p = 1 - b.life / b.maxLife;
        b.mesh.scale.setScalar(1 + p * b.maxScale);
        b.mesh.material.opacity = (1 - p) * 0.9;
      }
    }

    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i];
      s.life -= dt;
      if (s.life <= 0) {
        scene.remove(s.group);
        smokes.splice(i, 1);
      } else {
        const age = s.maxLife - s.life;
        const grow = Math.min(1, age / 1.1);
        const fade = s.life < 2.5 ? s.life / 2.5 : 1;
        s.puffs.forEach((p, idx) => {
          p.scale.setScalar(grow * (0.95 + Math.sin(age * 1.4 + idx) * 0.08));
          p.material.opacity = 0.72 * fade;
        });
      }
    }
  }

  // 檢測射線是否穿過任何作用中的煙霧團（供 AI 視線遮擋使用）
  function isBlockedBySmoke(from, to) {
    if (smokes.length === 0) return false;
    const seg = new THREE.Vector3().subVectors(to, from);
    const segLenSq = seg.lengthSq();
    if (segLenSq < 0.001) return false;

    for (const s of smokes) {
      const toCenter = new THREE.Vector3().subVectors(s.pos, from);
      const t = THREE.MathUtils.clamp(toCenter.dot(seg) / segLenSq, 0, 1);
      const closest = from.clone().addScaledVector(seg, t);
      if (closest.distanceToSquared(s.pos) < s.radius * s.radius) {
        return true;
      }
    }
    return false;
  }

  function clearAll(scene) {
    active.forEach(g => scene.remove(g.mesh));
    smokes.forEach(s => scene.remove(s.group));
    blasts.forEach(b => scene.remove(b.mesh));
    active.length = 0;
    smokes.length = 0;
    blasts.length = 0;
  }

  return {
    active,
    smokes,
    spawn,
    update,
    isBlockedBySmoke,
    clearAll
  };
})();
