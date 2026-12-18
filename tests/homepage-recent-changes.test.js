// Dependency-free source-function checks. Minimal DOM fixture, not a browser run.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(process.argv[2] || `${__dirname}/../OpenFoodFactsPower.user.js`, 'utf8');
function declaration(name) {
    const start = source.indexOf(`    function ${name}(`);
    assert.notEqual(start, -1, `${name} must exist`);
    const end = source.indexOf('\n    }', start);
    return source.slice(start, end + 6);
}
const funcs = declaration('isPageType') + '\n' + declaration('addHomepageRecentChangesLink');
let count = 0;
function run({url, classes = ['products_page'], existing = [], main = true, signedIn = false}) {
    const location = new URL(url);
    const inserted = [];
    const links = existing.map(href => ({href}));
    const document = {
        URL: url,
        // Login status is intentionally irrelevant to the source functions.
        cookie: signedIn ? 'session=fixture' : '',
        getElementById: id => id === 'main_column' ? (main ? {prepend: p => {inserted.push(p);links.push(...p.children);}} : null)
            : inserted.find(p => p.id === id),
        querySelectorAll: selector => {assert.equal(selector, 'a[href]');return links;},
        createElement: tag => ({tagName:tag,children:[],appendChild(child){this.children.push(child);}}),
    };
    const context = vm.createContext({document,window:{location},URL,URLSearchParams,proPlatform:false,
        $: selector => ({hasClass: name => selector === 'body' && classes.includes(name),length:0})});
    vm.runInContext(funcs + '\nconst pageType = isPageType(); addHomepageRecentChangesLink(); addHomepageRecentChangesLink();', context);
    count++;
    return inserted;
}
for (const host of ['world.openfoodfacts.org','fr.openfoodfacts.org','uk.openfoodfacts.org']) {
    for (const signedIn of [false,true]) {
        const url = `https://${host}/`;
        const added = run({url,signedIn});
        assert.equal(added.length,1);
        assert.equal(added[0].children[0].textContent,'Recent Changes');
        assert.equal(new URL(added[0].children[0].href,url).href,`https://${host}/cgi/recent_changes.pl?page=1&page_size=100`);
    }
}
for (const url of ['https://fr.openfoodfacts.org/cgi/search.pl?search_terms=milk','https://fr.openfoodfacts.org/?search_terms=milk','https://fr.openfoodfacts.org/2','https://fr.openfoodfacts.org/category/milk']) assert.equal(run({url}).length,0);
assert.equal(run({url:'https://fr.openfoodfacts.org/produit/123',classes:['product_page']}).length,0);
assert.equal(run({url:'https://fr.openfoodfacts.org/',main:false}).length,0);
assert.equal(run({url:'https://fr.openfoodfacts.org/',existing:['/cgi/recent_changes.pl?page=2']}).length,0);
assert.equal(run({url:'https://fr.openfoodfacts.org/',existing:['https://example.org/cgi/recent_changes.pl']}).length,1);
assert.equal(run({url:'https://fr.openfoodfacts.org/',existing:['http://[']}).length,1);
assert(source.indexOf('    addHomepageRecentChangesLink();') > source.indexOf('href="/cgi/recent_changes.pl?&page=1&page_size=100"'));
console.log(`PASS ${count} homepage source-function fixtures; duplicate invocation and locale assertions included`);
