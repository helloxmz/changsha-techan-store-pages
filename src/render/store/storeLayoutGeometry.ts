export function createLayoutGeometry(storeData) {
  const fixture = id => storeData.fixtures.find(item => item.id === id);
  const fixtureOutline = item => {
    const {x,y,w,d} = item;
    if (item.id !== '08' || !storeData.island) return [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
    const [referenceWidth,referenceDepth] = storeData.island.referenceSize;
    return storeData.island.outline.map(([dx,dy])=>[x+dx*w/referenceWidth,y+dy*d/referenceDepth]);
  };
  const islandTierOutline = (item,index) => {
    const outline = fixtureOutline(item);
    if (!storeData.island) return outline;
    const stepInset = storeData.island.stepInsetM;
    if (stepInset !== undefined) {
      const inset = index * stepInset;
      if (!inset) return outline;
      const {x:scaleX,y:scaleY} = storeData.scale;
      // 用米计算向内偏移，让斜边与直边都留出相同的净宽。
      const normals = outline.map(([x,y],i) => {
        const [nextX,nextY] = outline[(i+1)%outline.length];
        const dx = (nextX-x)/scaleX, dy = (nextY-y)/scaleY;
        const length = Math.hypot(dx,dy);
        return [-dy/length,dx/length];
      });
      return outline.map(([x,y],i) => {
        const [ax,ay] = normals[(i+normals.length-1)%normals.length];
        const [bx,by] = normals[i];
        const distance = inset/(1+ax*bx+ay*by);
        return [x+(ax+bx)*distance*scaleX,y+(ay+by)*distance*scaleY];
      });
    }
    const [,scale] = storeData.island.tiers[index];
    const centerX = item.x+item.w/2, centerY = item.y+item.d/2;
    return outline.map(([x,y])=>[centerX+(x-centerX)*scale,centerY+(y-centerY)*scale]);
  };
  return {fixture, fixtureOutline, islandTierOutline};
}
