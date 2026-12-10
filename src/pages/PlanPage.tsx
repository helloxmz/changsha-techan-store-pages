import {createRoot} from 'react-dom/client';
import '../styles/plan.css';
import '../lib/dev-guard';
import {flushSync} from 'react-dom';

function PlanPage() {
  return (
<main className="page page--wide"><header className="page-header page-header--compact">
<nav className="crumbs" aria-label="门店导航">
<a href="?page=home"><span aria-hidden="true">←</span> 门店首页</a>
<span className="sep" aria-hidden="true">·</span>
<a href={'?page=model&store=' + encodeURIComponent(new URLSearchParams(location.search).get('store') ?? '')}>3D 模型</a>
<span className="sep" aria-hidden="true">·</span>
<a href="?page=catalog">组件库</a>
</nav>
<h1>{decodeURIComponent(new URLSearchParams(location.search).get('store') ?? '')}</h1>
<p className="lede">二维平面设计 · V16 摆位底图</p>
</header>
<div className="layout"><section className="canvas" aria-label="平面图">
<div className="controls"><label><input id="dim" type="checkbox" defaultChecked /> 总尺寸</label><span role="group" aria-label="尺寸标注"><label><input type="radio" name="mode" value="fixtures" defaultChecked /> 柜体尺寸</label> <label><input type="radio" name="mode" value="aisles" /> 过道尺寸</label></span><label><input id="names" type="checkbox" defaultChecked /> 显示组件名称</label><label><input id="services-toggle" type="checkbox" defaultChecked /> 插座与监控</label><label><input id="ceiling-layout-toggle" type="checkbox" /> 灯轨与吊牌</label><label>原图叠加 <input id="blend" type="range" min="0" max="100" defaultValue="0" /><output id="percent">0%</output></label></div>
<div className="layer-switch" id="layer-switch" role="group" aria-label="按离地高度分层"></div>
<p className="plan-scroll-hint">平面图按桌面尺度显示，左右滑动查看；双指可进一步放大。</p>
<div className="sheet" id="sheet"><svg id="plan" role="img" aria-label="V16 二维平面设计，卷帘门在下方" xmlns="http://www.w3.org/2000/svg" width="2068" height="2980" viewBox="0 -648 2068 2980">
  <rect x="0" y="-648" width="2068" height="2980" fill="#f8f7f0"/>
  <g id="base-plan" transform="translate(0 2032) rotate(-90)">
  <rect width="2032" height="1268" fill="#f4f3ed"/>
  <g stroke="#ddd9ce" strokeWidth="2" opacity=".65">
    <path d="M0 0H2032M0 100H2032M0 200H2032M0 300H2032M0 400H2032M0 500H2032M0 600H2032M0 700H2032M0 800H2032M0 900H2032M0 1000H2032M0 1100H2032M0 1200H2032"/>
    <path d="M0 0V1268M100 0V1268M200 0V1268M300 0V1268M400 0V1268M500 0V1268M600 0V1268M700 0V1268M800 0V1268M900 0V1268M1000 0V1268M1100 0V1268M1200 0V1268M1300 0V1268M1400 0V1268M1500 0V1268M1600 0V1268M1700 0V1268M1800 0V1268M1900 0V1268M2000 0V1268"/>
  </g>
  </g>
<g id="store-layout" fill="#233f36" fontSize="25" fontFamily="system-ui,sans-serif"></g>
<g id="dimensions" fill="#31564b" fontSize="25"></g>
<g id="fixture-measurements" fill="#733721" fontSize="19"></g>
<g id="aisle-measurements" fill="#185967" fontSize="22"></g>
<g id="info-panel" fontSize="25"></g>
<g id="hotspots"></g>
<g id="ceiling-layout" pointerEvents="none"></g>
<g id="services" fontFamily="PingFang SC,sans-serif" pointerEvents="none">

<defs>
  <marker id="camera-direction" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
    <path d="M0 0L5 2.5L0 5Z" fill="#63368a"/>
  </marker>
  <g id="outlet-symbol" stroke="#a3431d" strokeWidth="2.5">
    <rect x="-11" y="-11" width="22" height="22" rx="4" fill="#fff7e9"/>
    <path d="M-4 -4v6m8 -6v6M0 5v2"/>
  </g>
  <g id="camera-symbol" stroke="#63368a" strokeWidth="2.5" fill="#f6eeff">
    <rect x="-10" y="-8" width="15" height="16" rx="3"/>
    <path d="M5 -4l8 -4v16L5 4Z"/>
  </g>
</defs>
<rect x="90" y="2292" width="968" height="35" rx="8" fill="#f2eee5"/>
<use href="#outlet-symbol" x="116" y="2310"/>
<text x="136" y="2310" textAnchor="start" dominantBaseline="middle" fill="#983c1b" stroke="#fffdf7" strokeWidth="6" paintOrder="stroke" fontSize="21" fontWeight="700">P 插座</text>
<use href="#camera-symbol" x="266" y="2310"/>
<text x="288" y="2310" textAnchor="start" dominantBaseline="middle" fill="#63368a" stroke="#fffdf7" strokeWidth="6" paintOrder="stroke" fontSize="21" fontWeight="700">C 摄像头 · 箭头为朝向</text>
<text x="1005" y="2310" textAnchor="end" dominantBaseline="middle" fill="#3c5348" stroke="#fffdf7" strokeWidth="6" paintOrder="stroke" fontSize="21" fontWeight="700">建议点位 · 安装高度待现场确认</text>
</g>
</svg>
<img id="original" hidden style={{opacity: 0}} alt="" src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjY4IiBoZWlnaHQ9IjIwMzIiIHZpZXdCb3g9IjAgMCAxMjY4IDIwMzIiPgogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgMjAzMikgcm90YXRlKC05MCkiPgogIDxyZWN0IHdpZHRoPSIyMDMyIiBoZWlnaHQ9IjEyNjgiIGZpbGw9IiNmN2Y0ZTkiLz4KICA8ZyBzdHJva2U9IiNkZGQ5Y2UiIHN0cm9rZS13aWR0aD0iMiIgb3BhY2l0eT0iLjY1Ij4KICAgIDxwYXRoIGQ9Ik0wIDBIMjAzMk0wIDEwMEgyMDMyTTAgMjAwSDIwMzJNMCAzMDBIMjAzMk0wIDQwMEgyMDMyTTAgNTAwSDIwMzJNMCA2MDBIMjAzMk0wIDcwMEgyMDMyTTAgODAwSDIwMzJNMCA5MDBIMjAzMk0wIDEwMDBIMjAzMk0wIDExMDBIMjAzMk0wIDEyMDBIMjAzMiIvPgogICAgPHBhdGggZD0iTTAgMFYxMjY4TTEwMCAwVjEyNjhNMjAwIDBWMTI2OE0zMDAgMFYxMjY4TTQwMCAwVjEyNjhNNTAwIDBWMTI2OE02MDAgMFYxMjY4TTcwMCAwVjEyNjhNODAwIDBWMTI2OE05MDAgMFYxMjY4TTEwMDAgMFYxMjY4TTExMDAgMFYxMjY4TTEyMDAgMFYxMjY4TTEzMDAgMFYxMjY4TTE0MDAgMFYxMjY4TTE1MDAgMFYxMjY4TTE2MDAgMFYxMjY4TTE3MDAgMFYxMjY4TTE4MDAgMFYxMjY4TTE5MDAgMFYxMjY4TTIwMDAgMFYxMjY4Ii8+CiAgPC9nPgogIDwhLS0gSW50ZXJpb3IgZmlsbCwgd2l0aCB0aGUgbGVmdCBzdG9yZWZyb250IHNpZGUgb3BlbiAtLT4KICA8cGF0aCBkPSJNMjUzIDkwSDE5ODBWMTA1OEg1MFYxOTZIMjUzWiIgZmlsbD0iI2ZmZmRmNyIvPgogIDwhLS0gU29saWQgYm91bmRhcnkgc2VnbWVudHMgb25seTsgbm8gd2FsbCBvbiB0aGUgbG9uZyBsZWZ0IGVkZ2UgLS0+CiAgPHBhdGggZD0iTTI1MyA5MEgxOTgwVjEwNThINTBNNTAgMTk2SDI1M1Y5MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjYTkzNjJiIiBzdHJva2Utd2lkdGg9IjEyIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPCEtLSBMZWZ0LXNpZGUgcm9sbC11cCBzaHV0dGVyIG9wZW5pbmcgLS0+CiAgPHJlY3QgeD0iMzgiIHk9IjE4NCIgd2lkdGg9IjUyIiBoZWlnaHQ9IjI4IiByeD0iNCIgZmlsbD0iIzY5NzE2ZiIgc3Ryb2tlPSIjNDI0YjQ5IiBzdHJva2Utd2lkdGg9IjQiLz48cGF0aCBkPSJNNDUgMTkwSDgzTTQ1IDE5OEg4M000NSAyMDZIODMiIHN0cm9rZT0iI2M0YzljNSIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPHBhdGggZD0iTTcgNjI1SDE0NSIgc3Ryb2tlPSIjMzE1NjRiIiBzdHJva2Utd2lkdGg9IjgiIG1hcmtlci1lbmQ9InVybCgjYXJyKSIvPgogIDxkZWZzPgogICAgPG1hcmtlciBpZD0iYXJyIiBtYXJrZXJXaWR0aD0iMTMiIG1hcmtlckhlaWdodD0iMTMiIHJlZlg9IjkiIHJlZlk9IjYiIG9yaWVudD0iYXV0byI+PHBhdGggZD0iTTAgMEwxMiA2TDAgMTJaIiBmaWxsPSIjMzE1NjRiIi8+PC9tYXJrZXI+CiAgPC9kZWZzPgoKICA8IS0tIFVwcGVyL3JlYXIgcGVyaW1ldGVyIGNvdW50ZXIgYW5kIG9wZW4taHVuZyBtZWF0IHJhaWwgLS0+CiAgPGcgZmlsbD0iI2U4ZGZjZSIgc3Ryb2tlPSIjMzE1NjRiIiBzdHJva2Utd2lkdGg9IjgiPgogICAgPHJlY3QgeD0iMjUzIiB5PSIxMzUiIHdpZHRoPSIzNjMiIGhlaWdodD0iNjAiIHJ4PSI0Ii8+CiAgICA8cmVjdCB4PSIxNjM1IiB5PSI5MCIgd2lkdGg9IjM0NSIgaGVpZ2h0PSI3MCIgcng9IjQiLz4KICA8L2c+CiAgPGcgc3Ryb2tlPSIjNmM0YjMyIiBzdHJva2Utd2lkdGg9IjciPgogICAgPHBhdGggZD0iTTI5MCAxMTNINTgwIi8+CiAgICA8cGF0aCBkPSJNMzE4IDExMVYxNDdNMzcwIDExMVYxNDdNNDIyIDExMVYxNDdNNDc0IDExMVYxNDdNNTI2IDExMVYxNDciLz4KICA8L2c+CiAgPHJlY3QgeD0iMjgwIiB5PSIxOTQiIHdpZHRoPSIzMTUiIGhlaWdodD0iMjYiIHJ4PSI4IiBmaWxsPSIjYjZiOWI0IiBzdHJva2U9IiM3MzdhNzUiIHN0cm9rZS13aWR0aD0iNCIvPgoKICA8IS0tIEVudHJhbmNlLXNpZGUgd2FsbCBmZWF0dXJlOiBsb2NhdGlvbiBtYXJrIG9ubHk7IGZpbmFsIG1hdGVyaWFscyBhbmQgbGlnaHRpbmcgZm9sbG93IHRoZSBzdHlsZSBZQU1MIC0tPgogIDxnPgogICAgPHJlY3QgeD0iOTIiIHk9IjMwMCIgd2lkdGg9IjE0NSIgaGVpZ2h0PSIxOTAiIHJ4PSI4IiBmaWxsPSIjZThkZmNlIiBzdHJva2U9IiM5Njc5NGYiIHN0cm9rZS13aWR0aD0iNyIvPgogICAgPHRleHQgIHg9IjE2NCIgeT0iMzk3IiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxNjQgMzk3KSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9IlNUS2FpdGksIEthaXRpIFNDLCBLYWlUaSwgc2VyaWYiIGZvbnQtc2l6ZT0iNDgiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiM0MDUyNDciPumVv+aymTwvdGV4dD4KICAgIDx0ZXh0ICB4PSIxNjQiIHk9IjQ2MCIgdHJhbnNmb3JtPSJyb3RhdGUoOTAgMTY0IDQ2MCkiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtZmFtaWx5PSJBcmlhbCwgc2Fucy1zZXJpZiIgZm9udC1zaXplPSIxOCIgZmlsbD0iIzZkNzE2NyI+5YWl5Y+j5L6n5aKZ6Im65pyv5a2XPC90ZXh0PgogIDwvZz4KCiAgPCEtLSBTaWRlIGZpeHR1cmVzIC0tPgogIDxnIGZpbGw9IiNlYmUyZDAiIHN0cm9rZT0iIzMxNWY1MiIgc3Ryb2tlLXdpZHRoPSI4Ij4KICAgIDxyZWN0IHg9IjE4OTAiIHk9IjY4MCIgd2lkdGg9IjEzNyIgaGVpZ2h0PSIxMjUiIHJ4PSI0Ii8+CiAgICA8cmVjdCB4PSIxODEwIiB5PSI5MDUiIHdpZHRoPSI4MCIgaGVpZ2h0PSIxNTMiIHJ4PSI0Ii8+CiAgPC9nPgogIDwhLS0gQ3VzdG9tZXIgYmVuY2ggYXQgcmlnaHQgd2FsbCAtLT4KICA8cmVjdCB4PSIxODg4IiB5PSI0MTAiIHdpZHRoPSI3OCIgaGVpZ2h0PSIyMTAiIHJ4PSI1IiBmaWxsPSIjOGI2MjQ3IiBzdHJva2U9IiM1MTNjMmUiIHN0cm9rZS13aWR0aD0iOCIvPgogIDxwYXRoIGQ9Ik0xOTA1IDQ0MEgxOTQ4TTE5MDUgNDkwSDE5NDhNMTkwNSA1NDBIMTk0OCIgc3Ryb2tlPSIjZDZiZDkyIiBzdHJva2Utd2lkdGg9IjgiLz4KCiAgPCEtLSBUaHJlZSBzZXBhcmF0ZSByZWN0YW5ndWxhciBwcm9kdWN0IGlzbGFuZHMgLS0+CiAgPGcgZmlsbD0iI2U1ZGNjNyIgc3Ryb2tlPSIjMzE1ZjUyIiBzdHJva2Utd2lkdGg9IjkiPgogICAgPHJlY3QgeD0iNjE2IiB5PSI5MCIgd2lkdGg9IjM1NSIgaGVpZ2h0PSIyMDUiIHJ4PSI2Ii8+CiAgICA8cmVjdCB4PSIxMDcwIiB5PSI5MCIgd2lkdGg9IjQ2MSIgaGVpZ2h0PSIyMDUiIHJ4PSI2Ii8+CiAgICA8cmVjdCB4PSI0MTAiIHk9IjY1MCIgd2lkdGg9IjQ2MiIgaGVpZ2h0PSIyMDUiIHJ4PSI2Ii8+CiAgPC9nPgogIDxnIGZpbGw9IiNiN2E2OGMiIHN0cm9rZT0iIzZiNjI1OCIgc3Ryb2tlLXdpZHRoPSI4Ij4KICAgIDxjaXJjbGUgY3g9IjY2OCIgY3k9IjE1MCIgcj0iNDIiLz48Y2lyY2xlIGN4PSI3ODgiIGN5PSIxNTAiIHI9IjQyIi8+PGNpcmNsZSBjeD0iOTA3IiBjeT0iMTUwIiByPSI0MiIvPgogICAgPGNpcmNsZSBjeD0iNjY4IiBjeT0iMjQwIiByPSI0MiIvPjxjaXJjbGUgY3g9Ijc4OCIgY3k9IjI0MCIgcj0iNDIiLz48Y2lyY2xlIGN4PSI5MDciIGN5PSIyNDAiIHI9IjQyIi8+CiAgICA8Y2lyY2xlIGN4PSIxMTI4IiBjeT0iMTUwIiByPSI0MiIvPjxjaXJjbGUgY3g9IjEyMzgiIGN5PSIxNTAiIHI9IjQyIi8+PGNpcmNsZSBjeD0iMTM0NyIgY3k9IjE1MCIgcj0iNDIiLz48Y2lyY2xlIGN4PSIxNDU2IiBjeT0iMTUwIiByPSI0MiIvPgogICAgPGNpcmNsZSBjeD0iMTEyOCIgY3k9IjI0MCIgcj0iNDIiLz48Y2lyY2xlIGN4PSIxMjM4IiBjeT0iMjQwIiByPSI0MiIvPjxjaXJjbGUgY3g9IjEzNDciIGN5PSIyNDAiIHI9IjQyIi8+PGNpcmNsZSBjeD0iMTQ1NiIgY3k9IjI0MCIgcj0iNDIiLz4KICAgIDxjaXJjbGUgY3g9IjQ2MiIgY3k9IjcxMCIgcj0iNDIiLz48Y2lyY2xlIGN4PSI1NzIiIGN5PSI3MTAiIHI9IjQyIi8+PGNpcmNsZSBjeD0iNjgxIiBjeT0iNzEwIiByPSI0MiIvPjxjaXJjbGUgY3g9Ijc5MCIgY3k9IjcxMCIgcj0iNDIiLz4KICAgIDxjaXJjbGUgY3g9IjQ2MiIgY3k9IjgwMCIgcj0iNDIiLz48Y2lyY2xlIGN4PSI1NzIiIGN5PSI4MDAiIHI9IjQyIi8+PGNpcmNsZSBjeD0iNjgxIiBjeT0iODAwIiByPSI0MiIvPjxjaXJjbGUgY3g9Ijc5MCIgY3k9IjgwMCIgcj0iNDIiLz4KICA8L2c+CgogIDwhLS0gTG9uZyBob3Jpem9udGFsIG9jdGFnb25hbCByaW5nIGlzbGFuZCwgcmlnaHQgb2YgY2VudGVyIC0tPgogIDxwYXRoIGQ9Ik0xMTI4IDUwMEgxNjMzTDE2ODIgNTc1Vjc2NUwxNjMzIDg1NUgxMTI4TDEwNzIgNzY1VjU3NVoiIGZpbGw9IiNlNGQzYjMiIHN0cm9rZT0iIzMxNWY1MiIgc3Ryb2tlLXdpZHRoPSIxMSIvPgogIDxwYXRoIGQ9Ik0xMTgyIDU1MkgxNTgzTDE2MTAgNjAwVjczNEwxNTgzIDc4OEgxMTgyTDExNDQgNzM0VjYwMFoiIGZpbGw9IiNmZmZkZjciIHN0cm9rZT0iIzMxNWY1MiIgc3Ryb2tlLXdpZHRoPSI5Ii8+CgogIDwhLS0gTG93ZXIgd2FsbDogdGhyZWUtcGFydCBjb3VudGVyIGFuZCByaWdodCBjYXNoaWVyL3BhY2tpbmcgc3RhdGlvbiAtLT4KICA8ZyBmaWxsPSIjZDZjN2FlIiBzdHJva2U9IiM4MDZlNTUiIHN0cm9rZS13aWR0aD0iNSI+CiAgICA8cmVjdCB4PSI0MzAiIHk9Ijk4MiIgd2lkdGg9IjQ0MCIgaGVpZ2h0PSI3NiIvPgogICAgPHJlY3QgeD0iODcwIiB5PSI5ODIiIHdpZHRoPSI1MTAiIGhlaWdodD0iNzYiLz4KICAgIDxyZWN0IHg9IjEzODAiIHk9Ijk4MiIgd2lkdGg9IjQzMCIgaGVpZ2h0PSI3NiIvPgogIDwvZz4KICA8cmVjdCB4PSIxODEwIiB5PSI5MDUiIHdpZHRoPSI4MCIgaGVpZ2h0PSIxNTMiIGZpbGw9IiNiOWM1YWQiIHN0cm9rZT0iIzMxNWY1MiIgc3Ryb2tlLXdpZHRoPSI4Ii8+CiAgPCEtLSBWMTI6IGR1Y2sgcmVmcmlnZXJhdG9yIGhvcml6b250YWwgbmVhciB0aGUgbGVmdCBkb29yd2F5OyBDaGFuZ3NoYSB3YWxsIGxldHRlcmluZyByZXRhaW5lZCAtLT4KICA8cmVjdCB4PSIxMjAiIHk9IjgyOCIgd2lkdGg9IjExNSIgaGVpZ2h0PSIyMzAiIHJ4PSI1IiBmaWxsPSIjZTdmMGVjIiBzdHJva2U9IiNhNTNiMzEiIHN0cm9rZS13aWR0aD0iMTIiLz4KICA8cGF0aCBkPSJNMjkyIDg0MFYxMDQ1IiBzdHJva2U9IiNhOGI2YjEiIHN0cm9rZS13aWR0aD0iNCIvPgogIDxwYXRoIGQ9Ik0xNzggOTQzSDI0IiBzdHJva2U9IiNhNTNiMzEiIHN0cm9rZS13aWR0aD0iMTEiIG1hcmtlci1lbmQ9InVybCgjYXJyKSIvPgogIDxwYXRoIGQ9Ik0xMjAgODI4VjEwNTgiIHN0cm9rZT0iI2E1M2IzMSIgc3Ryb2tlLXdpZHRoPSIxMCIvPgogIDx0ZXh0IHg9IjE3OCIgeT0iOTQzIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxNzggOTQzKSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIiBmb250LXdlaWdodD0iNzAwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjMjczZTM0Ij7phbHmnb/puK3lhrfmn5w8L3RleHQ+CiAgPGcgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIiBmb250LXdlaWdodD0iNzAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmaWxsPSIjMjczZTM0Ij4KICAgIDx0ZXh0ICB4PSI0MzUiIHk9IjE3NiIgdHJhbnNmb3JtPSJyb3RhdGUoOTAgNDM1IDE3NikiIGZvbnQtc2l6ZT0iMjIiPuaMguiFiuiCieautTwvdGV4dD4KICAgIDx0ZXh0ICB4PSI3OTQiIHk9IjcyIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCA3OTQgNzIpIiBmb250LXNpemU9IjIyIj7lspvmn5wxPC90ZXh0PgogICAgPHRleHQgIHg9IjEzMDAiIHk9IjcyIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxMzAwIDcyKSIgZm9udC1zaXplPSIyMiI+5bKb5p+cMjwvdGV4dD4KICAgIDx0ZXh0ICB4PSI2NDAiIHk9IjYzMiIgdHJhbnNmb3JtPSJyb3RhdGUoOTAgNjQwIDYzMikiIGZvbnQtc2l6ZT0iMjIiPuWym+afnDM8L3RleHQ+CiAgICA8dGV4dCAgeD0iMTM3NyIgeT0iNjgwIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxMzc3IDY4MCkiIGZvbnQtc2l6ZT0iMjgiPuWFq+i+ueW9oueOr+WymzwvdGV4dD4KICAgIDx0ZXh0ICB4PSIxMTAwIiB5PSIxMDc4IiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxMTAwIDEwNzgpIiBmb250LXNpemU9IjIzIj7kuIvkvqfliIbmrrXmn5zlj7DvvIjkuInmrrXvvIk8L3RleHQ+CiAgICA8dGV4dCAgeD0iMTg0OCIgeT0iODkwIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxODQ4IDg5MCkiIGZvbnQtc2l6ZT0iMTkiPuaUtumTti/miZPljIU8L3RleHQ+CiAgICA8dGV4dCAgeD0iMTkzNSIgeT0iNzQ4IiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAxOTM1IDc0OCkiIGZvbnQtc2l6ZT0iMTgiPuWPs+S+p+efreafnDwvdGV4dD4KICAgIDx0ZXh0ICB4PSIxOTI1IiB5PSIzOTAiIHRyYW5zZm9ybT0icm90YXRlKDkwIDE5MjUgMzkwKSIgZm9udC1zaXplPSIxOCI+6Z2g5aKZ6ZW/5qSFPC90ZXh0PgogICAgPHRleHQgIHg9IjI1NyIgeT0iOTQzIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCAyNTcgOTQzKSIgZm9udC1zaXplPSIyMCI+6bit5Yaw5p+c77yI6LS05Y+z5aKZ44CB5YWl5Y+j5Y+z56uv77yJPC90ZXh0PgogICAgPHRleHQgIHg9IjI4IiB5PSI1ODAiIHRyYW5zZm9ybT0icm90YXRlKDkwIDI4IDU4MCkiIGZvbnQtc2l6ZT0iMjIiIHRleHQtYW5jaG9yPSJlbmQiPuWbvumdouS4i+S+p+S4uuWNt+W4mOmXqOWFpeWPozwvdGV4dD4KICAgIDx0ZXh0ICB4PSI4MiIgeT0iNjIwIiB0cmFuc2Zvcm09InJvdGF0ZSg5MCA4MiA2MjApIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNmQ3MTY3IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIj7puK3mn5zmqKrlkJHotLTlj7PkvqflopnlubbpnaDkuIvkvqflhaXlj6Plj7Pnq6/vvIzlsZXnpLrmnJ3lpJbvvJvnuqLoibLnspfnrq3lpLTmnJ3pl6jlpJbvvJvlupfpk7rnuqYzLjht5a69w5c3LjJt6L+b5rex77yM5b6F546w5Zy65aSN5bC6PC90ZXh0PgogIDwvZz4KICA8L2c+Cjwvc3ZnPgo=" /></div>
</section><aside><h2>读图</h2><ul>
<li>卷帘门位于门头段临街外沿，上方是店尾。</li>
<li>入口左端为朝街的卧式玻璃展示冷柜，罩下柜身深绿，示意总高 0.88 m。</li>
<li>右墙贴墙挂腊肉，下设接油槽。</li>
<li>08 为实心三层八边形展台，上面两层各高 30 cm，台阶四周各留 15 cm 陈列面，顶层为完整台面。</li>
<li>左右沿墙组合柜下方为 0.70 m 带门底柜，上方为 1.45 m 展示柜，总高 2.15 m。左墙三段展示柜的店尾端接收银打包台，长椅靠小仓库右侧隔墙。</li>
<li>左右墙为米白稻草漆，柜顶单排浅砖红礼品袋，袋宽 34 cm、高 20 cm（含提手）。</li>
<li id="lighting-notes"></li>
</ul><p>扩后店内约 3.8 × 9.2 m，另有 0.8 m 门头段。柜体、门洞和通道净宽以现场复尺为准。网格用作图面参考。</p>
<p style={{marginTop: 12}}></p>
</aside></div><output id="component-tip" hidden></output></main>
  );
}

export function mountPlanPage(host) {
  const root = createRoot(host);
  flushSync(() => root.render(<PlanPage />));
}
