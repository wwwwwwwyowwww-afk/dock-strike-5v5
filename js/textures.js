/* ==========================================================================
   textures.js — 程序化貨櫃、木箱、水泥地與 CS 戰術區域標記貼圖
   ========================================================================== */
window.DS = window.DS || {};

DS.Textures = (() => {
  function createContainerTexture(baseColor, codeText, siteMark = '') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 128);

    // 波紋鋼板凹凸光影
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x, 8, 4, 112);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x + 4, 8, 2, 112);
    }

    // 鋼樑邊框
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(0, 0, 256, 8);
    ctx.fillRect(0, 120, 256, 8);

    // 貨櫃編號與警示條
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(codeText, 14, 34);

    ctx.fillStyle = 'rgba(242,182,61,0.8)';
    ctx.fillRect(14, 42, 68, 4);

    if (siteMark) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText(siteMark, 185, 86);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createCrateTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#9b7345';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = '#5c4020';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);

    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(118, 118);
    ctx.moveTo(118, 10);
    ctx.lineTo(10, 118);
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let y = 22; y < 110; y += 22) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(10, y, 108, 2);
    }
    return new THREE.CanvasTexture(c);
  }

  function createConcreteTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#687078';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 10);
    return tex;
  }

  function createGroundDecal(label, color) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = color;
    ctx.font = 'bold 48px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 66);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false });
  }

  return {
    createContainerTexture,
    createCrateTexture,
    createConcreteTexture,
    createGroundDecal
  };
})();
