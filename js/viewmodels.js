/* ==========================================================================
   viewmodels.js — 第一身 3D 武器與投擲物模型 (含 AWP 狙擊鏡、USP 消音器、檢視動畫)
   ========================================================================== */
window.DS = window.DS || {};

DS.Viewmodels = (() => {
  let group = null;
  let muzzleFlash = null;
  let awpBolt = null;
  const models = {};

  function buildAK47() {
    const g = new THREE.Group();
    const steel = new THREE.MeshLambertMaterial({ color: 0x262a30 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x804720 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.105, 0.44), steel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 6), steel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.39);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.22), wood);
    handguard.position.set(0, 0.004, -0.26);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.095, 0.26), wood);
    stock.position.set(0, -0.02, 0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.22, 0.078), steel);
    mag.position.set(0, -0.14, -0.06);
    mag.rotation.x = 0.26;
    g.add(body, barrel, handguard, stock, mag);
    g.position.set(0.26, -0.24, -0.45);
    return g;
  }

  function buildM4A4() {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x1e2228 });
    const rail = new THREE.MeshLambertMaterial({ color: 0x353b44 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.10, 0.42), dark);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.076, 0.26), rail);
    handguard.position.set(0, 0.012, -0.28);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.36, 6), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.42);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.11), rail);
    sight.position.set(0, 0.072, -0.02);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.10, 0.25), dark);
    stock.position.set(0, -0.015, 0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.19, 0.072), rail);
    mag.position.set(0, -0.13, -0.06);
    mag.rotation.x = 0.1;
    g.add(body, handguard, barrel, sight, stock, mag);
    g.position.set(0.26, -0.24, -0.45);
    return g;
  }

  function buildAWP() {
    const g = new THREE.Group();
    const olive = new THREE.MeshLambertMaterial({ color: 0x3c5234 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x1c1f24 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x26486e });

    // 橄欖綠槍身與槍托
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.105, 0.56), olive);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.115, 0.28), olive);
    stock.position.set(0, -0.018, 0.36);

    // 狙擊重槍管 + 制退器
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.68, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.022, -0.54);
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.085), dark);
    brake.position.set(0, 0.022, -0.88);

    // 狙擊瞄準鏡與鏡座
    const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.34, 10), dark);
    scopeBody.rotation.x = Math.PI / 2;
    scopeBody.position.set(0, 0.092, -0.06);
    const scopeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.08, 10), dark);
    scopeFront.rotation.x = Math.PI / 2;
    scopeFront.position.set(0, 0.092, -0.24);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 10), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.092, 0.112);

    // 拉栓手把 (射擊後會有拉栓動作)
    awpBolt = new THREE.Group();
    const boltRod = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.014), new THREE.MeshLambertMaterial({ color: 0x8d97a3 }));
    boltRod.position.set(-0.045, 0.03, 0.04);
    awpBolt.add(boltRod);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.09), dark);
    mag.position.set(0, -0.09, -0.08);

    g.add(chassis, stock, barrel, brake, scopeBody, scopeFront, lens, awpBolt, mag);
    g.position.set(0.25, -0.24, -0.42);
    return g;
  }

  function buildUSPS() {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x22252b });
    const gripMat = new THREE.MeshLambertMaterial({ color: 0x14161a });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.07, 0.25), dark);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.20, 10), gripMat);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.008, -0.22);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.145, 0.068), gripMat);
    grip.position.set(0, -0.088, 0.085);
    grip.rotation.x = 0.22;
    g.add(slide, suppressor, grip);
    g.position.set(0.24, -0.23, -0.42);
    return g;
  }

  function buildDeagle() {
    const g = new THREE.Group();
    const chrome = new THREE.MeshLambertMaterial({ color: 0xb6c0cb });
    const gripMat = new THREE.MeshLambertMaterial({ color: 0x1a1c20 });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.088, 0.32), chrome);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.05, 0.12), chrome);
    barrel.position.set(0, 0.014, -0.20);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.16, 0.076), gripMat);
    grip.position.set(0, -0.10, 0.095);
    grip.rotation.x = 0.22;
    g.add(slide, barrel, grip);
    g.position.set(0.24, -0.23, -0.44);
    return g;
  }

  function buildKnife() {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.15, 8), new THREE.MeshLambertMaterial({ color: 0x1d2024 }));
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.20, 0.046), new THREE.MeshLambertMaterial({ color: 0xd0dae5 }));
    blade.position.set(0, 0.16, -0.02);
    blade.rotation.x = -0.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12), new THREE.MeshLambertMaterial({ color: 0x333942 }));
    ring.position.set(0, -0.09, 0);
    g.add(handle, blade, ring);
    g.rotation.set(-0.75, 0.25, 0.35);
    g.position.set(0.26, -0.22, -0.38);
    return g;
  }

  function buildGrenade(type) {
    const g = new THREE.Group();
    if (type === 'he') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), new THREE.MeshLambertMaterial({ color: 0x3c5234 }));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.069, 0.069, 0.02, 12), new THREE.MeshLambertMaterial({ color: 0xe6b822 }));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0x555c66 }));
      top.position.y = 0.075;
      g.add(body, band, top);
    } else if (type === 'flash') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.15, 12), new THREE.MeshLambertMaterial({ color: 0x8f9aa6 }));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.028, 12), new THREE.MeshLambertMaterial({ color: 0x2f74c0 }));
      band.position.y = 0.02;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.036, 8), new THREE.MeshLambertMaterial({ color: 0x32373d }));
      top.position.y = 0.09;
      g.add(body, band, top);
    } else {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.16, 12), new THREE.MeshLambertMaterial({ color: 0x5c646d }));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.028, 12), new THREE.MeshLambertMaterial({ color: 0x4ca662 }));
      band.position.y = 0.02;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.036, 8), new THREE.MeshLambertMaterial({ color: 0x2b2f35 }));
      top.position.y = 0.095;
      g.add(body, band, top);
    }
    g.position.set(0.24, -0.22, -0.40);
    return g;
  }

  function init(camera) {
    group = new THREE.Group();
    camera.add(group);

    muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0 })
    );
    group.add(muzzleFlash);

    models.ak47 = buildAK47();
    models.m4a4 = buildM4A4();
    models.awp = buildAWP();
    models.usps = buildUSPS();
    models.deagle = buildDeagle();
    models.knife = buildKnife();
    models.he = buildGrenade('he');
    models.flash = buildGrenade('flash');
    models.smoke = buildGrenade('smoke');

    Object.values(models).forEach(m => {
      m.visible = false;
      group.add(m);
    });
  }

  function showWeapon(weaponId) {
    Object.entries(models).forEach(([k, m]) => {
      m.visible = k === weaponId;
    });
  }

  function triggerMuzzleFlash(weaponId) {
    if (!muzzleFlash) return;
    if (weaponId === 'usps') {
      muzzleFlash.scale.setScalar(0.35);
      muzzleFlash.position.set(0.24, -0.18, -0.82);
    } else if (weaponId === 'awp') {
      muzzleFlash.scale.setScalar(1.45);
      muzzleFlash.position.set(0.25, -0.17, -1.25);
    } else {
      muzzleFlash.scale.setScalar(1.0);
      muzzleFlash.position.set(0.25, -0.18, -0.96);
    }
    muzzleFlash.material.opacity = 0.92;
    setTimeout(() => {
      if (muzzleFlash) muzzleFlash.material.opacity = 0;
    }, 45);
  }

  function updateTransform({ visible, bobPhase, isMoving, reloading, reloadProgress, recoilZ, swing, inspectTimer, boltTimer, pinPulled }) {
    if (!group) return;
    group.visible = visible;
    if (!visible) return;

    const bobX = isMoving ? Math.cos(bobPhase) * 0.008 : 0;
    const bobY = isMoving ? Math.sin(bobPhase * 2) * 0.008 : 0;
    const reloadDip = reloading ? Math.sin(reloadProgress * Math.PI) * 0.16 : 0;
    const pullBack = pinPulled ? 0.09 : 0;

    group.position.set(
      bobX,
      bobY - reloadDip,
      recoilZ - swing * 0.14 + pullBack
    );

    // 檢視武器動畫 [F] 或 拉栓傾斜
    let rotY = 0;
    let rotZ = 0;
    let rotX = swing * 0.45;
    if (inspectTimer > 0) {
      const phase = Math.sin((inspectTimer / 2.2) * Math.PI);
      rotY = phase * 0.72;
      rotZ = phase * 0.25;
      rotX += phase * 0.15;
    }
    if (boltTimer > 0) {
      const bp = Math.sin((boltTimer / 1.1) * Math.PI);
      rotZ -= bp * 0.22;
      if (awpBolt) awpBolt.position.z = bp * 0.09;
    } else if (awpBolt) {
      awpBolt.position.z = 0;
    }

    group.rotation.set(rotX, rotY, rotZ);
  }

  return {
    init,
    showWeapon,
    triggerMuzzleFlash,
    updateTransform
  };
})();
