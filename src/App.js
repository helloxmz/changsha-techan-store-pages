// 单入口路由：?page=model|plan|catalog|products，缺省首页。
// 门店来自 ?store=，edit / component-preview / store-preview 等参数原样透传。
const page = new URLSearchParams(location.search).get('page') ?? 'home';

if (page === 'model') await import('./entry/model.js');
else if (page === 'plan') await import('./entry/plan.js');
else if (page === 'catalog') await import('./pages/Catalog.jsx');
else if (page === 'products') await import('./pages/Products.jsx');
else await import('./pages/Home.jsx');
