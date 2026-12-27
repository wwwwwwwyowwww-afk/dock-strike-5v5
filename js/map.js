/* ==========================================================================
   map.js — 80m x 44m 長方形對稱碼頭地圖、3D AABB 碰撞盒（支援跳上木箱與手榴彈立體反彈）
   ========================================================================== */
window.DS = window.DS || {};

DS.Map = (() => {
  const colliders = [];      // { minX, maxX, minY, maxY, minZ, maxZ, penetrable, color }
  const obstacleMeshes = []; // 供子彈、手榴彈視線射線檢測
  let seaGeo = null;

  function build(scene) {
    colliders.length = 0;
    obstacleMeshes.length = 0;

    const W = DS.MAP.W;
    const D = DS.MAP.D;

    const containerMaterials = [
      new THREE.MeshLambertMaterial({ map: DS.Textures.createContainerTexture('#9b2d2c', 'DSKU 1042', 'A') }),
      new THREE.MeshLambertMaterial({ map: DS.Textures.createContainerTexture('#265282', 'HKPT 8821', 'B') }),
      new THREE.MeshLambertMaterial({ map: DS.Textures.createContainerTexture('#2c6b4f', 'MSCU 3905') }),
      new THREE.MeshLambertMaterial({ map: DS.Textures.createContainerTexture('#c56727', 'OCLU 5510') }),
      new THREE.MeshLambertMaterial({ map: DS.Textures.createContainerTexture('#5b6775', 'COSU 7742') })
    ];
    const crateMat = new THREE.MeshLambertMaterial({ map: DS.Textures.createCrateTexture() });

    // 碼頭水泥地面
    const dockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(W, 2.4, D),
      new THREE.MeshLambertMaterial({ map: DS.Textures.createConcreteTexture() })
    );
    dockMesh.position.set(0, -1.2, 0);
    dockMesh.receiveShadow = true;
    dockMesh.userData = { penetrable: false };
    scene.add(dockMesh);
    obstacleMeshes.push(dockMesh);

    // 黃黑碼頭邊緣警戒條
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xe6b822 });
    [-D / 2 + 0.35, D / 2 - 0.35].forEach(z => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.55), hazardMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.02, z);
      scene.add(strip);
    });

    // CS 地面區域標示 (A / B / MID)
    const addDecal = (x, z, label, color) => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), DS.Textures.createGroundDecal(label, color));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, 0.025, z);
      scene.add(plane);
    };
    addDecal(0, -15, 'A', 'rgba(242, 182, 61, 0.9)');
    addDecal(0, 15, 'B', 'rgba(92, 168, 230, 0.9)');
    addDecal(0, 4.2, 'MID', 'rgba(255, 255, 255, 0.6)');

    // 港口海面
    seaGeo = new THREE.PlaneGeometry(380, 380, 28, 28);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMesh = new THREE.Mesh(
      seaGeo,
      new THREE.MeshPhongMaterial({ color: 0x184b6e, shininess: 68, flatShading: true })
    );
    seaMesh.position.y = -1.75;
    scene.add(seaMesh);

    // 碼頭防撞柱
    const bollardMat = new THREE.MeshLambertMaterial({ color: 0xd9a621 });
    for (let x = -36; x <= 36; x += 12) {
      [-D / 2 + 0.9, D / 2 - 0.9].forEach(z => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.9, 8), bollardMat);
        b.position.set(x, 0.45, z);
        b.castShadow = true;
        scene.add(b);
      });
    }

    // 背景龍門吊
    function addGantryCrane(x, z) {
      const group = new THREE.Group();
      const mat = new THREE.MeshLambertMaterial({ color: 0xb83a2d });
      const legGeo = new THREE.BoxGeometry(1.1, 24, 1.1);
      [[-5, -2.5], [5, -2.5], [-5, 2.5], [5, 2.5]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(lx, 12, lz);
        group.add(leg);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 36), mat);
      beam.position.set(0, 23, 0);
      group.add(beam);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 4.2), new THREE.MeshLambertMaterial({ color: 0xeeeeee }));
      cabin.position.set(0, 20.5, z > 0 ? -7 : 7);
      group.add(cabin);
      group.position.set(x, -1, z);
      scene.add(group);
    }
    addGantryCrane(-18, -28);
    addGantryCrane(18, 28);

    // 遠景貨輪輪廓
    const shipGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(58, 7, 14), new THREE.MeshLambertMaterial({ color: 0x25303b }));
    hull.position.y = 1.5;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 10, 11), new THREE.MeshLambertMaterial({ color: 0xd8dfe6 }));
    bridge.position.set(-18, 9, 0);
    shipGroup.add(hull, bridge);
    shipGroup.position.set(14, -1, -48);
    scene.add(shipGroup);

    const COLOR_HEX = ['#a83838', '#33659c', '#36805f', '#d17332', '#6e7c8c'];

    function addBoxObstacle(x, y, z, w, h, d, mat, radarColor, penetrable = false) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { penetrable };
      scene.add(mesh);
      obstacleMeshes.push(mesh);

      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        penetrable,
        color: radarColor
      });
    }

    function addContainer(x, z, rot90, colorIdx, stacked = false) {
      const w = rot90 ? 2.8 : 7.6;
      const d = rot90 ? 7.6 : 2.8;
      const h = 3.0;
      addBoxObstacle(x, 0, z, w, h, d, containerMaterials[colorIdx], COLOR_HEX[colorIdx], false);
      if (stacked) {
        const topIdx = (colorIdx + 2) % containerMaterials.length;
        addBoxObstacle(x, h, z, w, h, d, containerMaterials[topIdx], COLOR_HEX[topIdx], false);
      }
    }

    function addCrate(x, z, size = 1.6, y = 0) {
      addBoxObstacle(x, y, z, size, size, size, crateMat, '#9b7345', true); // 木箱支援 CS:GO 穿射 (Wallbang)
    }

    // 對稱三路碼頭地圖佈局
    // 1. 出生點前戰術掩體（可讓 AWP 狙擊手卡點與過點對槍）
    [-25, 25].forEach((sx, i) => {
      addContainer(sx, -8.8, true, i === 0 ? 1 : 0, false);
      addContainer(sx, 8.8, true, i === 0 ? 1 : 0, false);
      addCrate(sx + (sx < 0 ? 3.8 : -3.8), 0, 1.8);
      // 台階式可攀爬木箱（跳上去可架 AWP 狙擊長線）
      addCrate(sx + (sx < 0 ? 1.8 : -1.8), -13.5, 1.15);
      addCrate(sx + (sx < 0 ? 1.8 : -1.8), 13.5, 1.15);
    });

    // 2. 北路 (A區) 與南路 (B區) 雙層高貨櫃
    addContainer(-12, -14.5, false, 2, true);
    addContainer(12, -14.5, false, 3, true);
    addContainer(-12, 14.5, false, 3, true);
    addContainer(12, 14.5, false, 2, true);

    // 3. 中路交火區掩體（留出經典 CS 中路對狙縫隙）
    addContainer(-10, -4.4, false, 4, false);
    addContainer(10, 4.4, false, 4, false);
    addContainer(0, -10.5, true, 0, false);
    addContainer(0, 10.5, true, 1, false);

    // 4. 正中央與兩翼可穿射木箱群
    addCrate(0, 0, 1.8);
    addCrate(-2.1, 1.2, 1.25);
    addCrate(2.1, -1.2, 1.25);
    addCrate(-17, -14.5, 1.5);
    addCrate(17, 14.5, 1.5);
    addCrate(-17, 14.5, 1.5);
    addCrate(17, -14.5, 1.5);
  }

  function updateWaves(elapsed) {
    if (!seaGeo) return;
    const posAttr = seaGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, Math.sin(vx * 0.08 + elapsed * 1.8) * 0.24 + Math.cos(vz * 0.09 + elapsed * 1.4) * 0.2);
    }
    posAttr.needsUpdate = true;
  }

  // 水平碰撞 + 計算腳下最高可站立高度（支援跳上木箱！）
  function resolvePlayerCollisions(pos, radius, eyeHeight, currentFootY) {
    const halfW = DS.MAP.W / 2 - radius - 0.6;
    const halfD = DS.MAP.D / 2 - radius - 0.6;
    pos.x = Math.max(-halfW, Math.min(halfW, pos.x));
    pos.z = Math.max(-halfD, Math.min(halfD, pos.z));

    let groundY = 0;
    for (const box of colliders) {
      // 如果玩家腳底已經高於方塊頂部（容許 0.22m 踏步高度），就可以站上去
      const onTop = currentFootY >= box.maxY - 0.22;
      const inXZ = pos.x + radius > box.minX && pos.x - radius < box.maxX &&
                   pos.z + radius > box.minZ && pos.z - radius < box.maxZ;
      if (onTop && inXZ) {
        groundY = Math.max(groundY, box.maxY);
        continue;
      }

      // 否則做水平圓柱-AABB推離
      if (currentFootY < box.maxY - 0.1 && currentFootY + eyeHeight > box.minY) {
        const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        }
      }
    }
    return groundY;
  }

  function resolveBotCollisions(pos, radius) {
    const halfW = DS.MAP.W / 2 - radius - 0.6;
    const halfD = DS.MAP.D / 2 - radius - 0.6;
    pos.x = Math.max(-halfW, Math.min(halfW, pos.x));
    pos.z = Math.max(-halfD, Math.min(halfD, pos.z));

    for (const box of colliders) {
      if (box.minY > 2.0) continue;
      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const overlap = radius - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      }
    }
  }

  function getCallout(pos) {
    if (pos.x < -24) return 'CT SPAWN (藍隊重生點)';
    if (pos.x > 24) return 'T SPAWN (紅隊重生點)';
    if (pos.z < -9) return 'NORTH / A-LONG (北路 A 區)';
    if (pos.z > 9) return 'SOUTH / B-SITE (南路 B 區)';
    return 'MID CONTAINER YARD (中路貨櫃區)';
  }

  return {
    colliders,
    obstacleMeshes,
    build,
    updateWaves,
    resolvePlayerCollisions,
    resolveBotCollisions,
    getCallout
  };
})();
