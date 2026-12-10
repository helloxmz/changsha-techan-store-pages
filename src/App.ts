// 单入口路由：?page=model|plan|catalog|products，缺省首页。
// 门店来自 ?store=，edit / component-preview / store-preview 等参数原样透传。
// 设计系统基线先于页面样式加载：所有页面共用同一套 token 与元素样式。
import './styles/base.css';

export {};

const page = new URLSearchParams(location.search).get('page') ?? 'home';

if (page === 'model') await import('./entry/model');
else if (page === 'plan') await import('./entry/plan');
else if (page === 'catalog') await import('./pages/Catalog');
else if (page === 'products') await import('./pages/Products');
else await import('./pages/Home');
