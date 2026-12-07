const target = new URL(document.querySelector('a').href);
target.search = location.search;
target.hash = location.hash;
location.replace(target.href);
