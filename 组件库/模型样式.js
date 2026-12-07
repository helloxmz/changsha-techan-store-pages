export function createCatalogAppearance({THREE, scene, host, renderer, getPaletteMaterials, setPreviewCamera, draw, applyFinishPalette}) {
  // Store meshes retain their base finishes so the palette and live preview can be reapplied.
  const catalogMeshes = new Map();
  let activeCatalogFixture;
  let catalogPreviewScene;

  function withCatalogFixture(fixture, drawFixture) {
    activeCatalogFixture = fixture;
    try {
      drawFixture();
    } finally {
      activeCatalogFixture = undefined;
    }
  }

  function registerCatalogMesh(mesh) {
    if (!activeCatalogFixture) return;
    const {doorGreen, islandDoorGreen, worktopWood, shelfWood, wood} = getPaletteMaterials();
    const entries = catalogMeshes.get(activeCatalogFixture) ?? [];
    if (!entries.length) catalogMeshes.set(activeCatalogFixture, entries);
    const material = mesh.material;
    let role;
    let original;
    if (material.isMeshStandardMaterial && !material.transparent && !material.transmission) {
      original = '#' + material.color.getHexString();
      if ([doorGreen,islandDoorGreen,worktopWood,shelfWood,'#c5a777'].includes(original)) role = 'accent';
      if ([wood,'#6f5a48','#86938c','#acc5b9'].includes(original)) role = 'body';
      if (['vacuum','sealer'].includes(activeCatalogFixture.kind)) {
        if (original === '#b7c2c5') role = 'body';
        if (original === '#263439') role = 'accent';
      }
      if (activeCatalogFixture.kind === 'cooler') {
        if (original === doorGreen) role = 'body';
        if (original === '#aeb7b9') role = 'accent';
      }
    }
    entries.push({mesh, role, original, map: material.map});
  }

  function applyCatalogStyles(palette, roleColors) {
    const {woodGrain, cabinetFinishRoles} = getPaletteMaterials();
    for (const [fixture, entries] of catalogMeshes) {
      const style = fixture.style ?? {};
      for (const {mesh, role, original, map} of entries) {
        mesh.material.userData.paintCatalogStyle?.(style);
        if (!role) continue;
        const {material} = mesh;
        const finish = style.finish;
        const texture = finish === 'matte' ? null : finish === 'grain' ? (map ?? woodGrain) : map;
        material.color.set(style[role] ?? roleColors[cabinetFinishRoles.get(material)] ?? palette[original] ?? original);
        if (texture !== material.map) {
          material.map = texture;
          material.needsUpdate = true;
        }
      }
    }
  }

  function showCatalogPreview(componentId) {
    const match = [...catalogMeshes].find(([fixture]) => fixture.componentId === componentId);
    if (!match) {
      const notice = document.createElement('p');
      notice.className = 'error';
      notice.textContent = '此组件暂无可预览的模型实例。';
      host.replaceChildren(notice);
      return;
    }
    const [fixture, entries] = match;
    scene.updateMatrixWorld(true);
    const isolated = new THREE.Group();
    catalogPreviewScene = new THREE.Scene();
    catalogPreviewScene.background = scene.background;
    catalogPreviewScene.add(isolated);
    for (const child of scene.children) {
      if (child.isLight) catalogPreviewScene.add(child.clone());
    }
    for (const {mesh} of entries) isolated.attach(mesh);

    const bounds = new THREE.Box3().setFromObject(isolated);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    let angle = ['wall-base','upper','rack'].includes(fixture.kind) ? -.85 : .85;
    if (fixture.kind === 'changsha-wall') angle = 1.42;
    if (fixture.kind === 'sealer') angle = -1.02;
    const elevation = fixture.kind === 'changsha-wall' ? .12 : .48;
    const span = Math.max(size.y, Math.hypot(size.x,size.z) / (host.clientWidth / host.clientHeight)) * 1.45;
    setPreviewCamera({angle, elevation, center, span});
    draw();

    addEventListener('message', event => {
      if (event.source !== parent || (location.protocol !== 'file:' && event.origin !== location.origin)) return;
      const data = event.data;
      if (data?.id !== componentId || !['component-style-preview','component-thumbnail-request'].includes(data.type)) return;
      const style = data.style;
      if (!style || typeof style !== 'object') return;
      fixture.style = {};
      for (const key of ['body','accent']) {
        if (typeof style[key] === 'string' && /^#[0-9a-f]{6}$/i.test(style[key])) fixture.style[key] = style[key];
      }
      if (['matte','grain'].includes(style.finish)) fixture.style.finish = style.finish;
      applyFinishPalette();
      draw();
      if (data.type === 'component-thumbnail-request') {
        event.source.postMessage({
          type: 'component-thumbnail',
          id: componentId,
          url: renderer.domElement.toDataURL('image/png')
        }, location.protocol === 'file:' ? '*' : event.origin);
      }
    });
    if (parent !== window) {
      parent.postMessage({type:'component-preview-ready', id:componentId},
        location.protocol === 'file:' ? '*' : location.origin);
    }
  }
  return {catalogMeshes, withCatalogFixture, registerCatalogMesh, applyCatalogStyles, showCatalogPreview, getPreviewScene: () => catalogPreviewScene};
}
