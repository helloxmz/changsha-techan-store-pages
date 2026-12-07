export function createLayoutGeometry(storeData) {
  const fixture = id => storeData.fixtures.find(item => item.id === id);
  const fixtureOutline = item => {
    const {x,y,w,d} = item;
    if (item.id !== '08') return [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
    const [referenceWidth,referenceDepth] = storeData.island.referenceSize;
    return storeData.island.outline.map(([dx,dy])=>[x+dx*w/referenceWidth,y+dy*d/referenceDepth]);
  };
  const islandTierOutline = (item,scale) => {
    const centerX = item.x+item.w/2, centerY = item.y+item.d/2;
    return fixtureOutline(item).map(([x,y])=>[centerX+(x-centerX)*scale,centerY+(y-centerY)*scale]);
  };
  return {fixture, fixtureOutline, islandTierOutline};
}
