const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
require('tsconfig-paths').register({
  baseUrl: require('node:path').resolve(__dirname, '..'),
  paths: require('../tsconfig.json').compilerOptions.paths,
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost', pretendToBeVisual: true,
});
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
for (const name of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter',
  'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'DocumentFragment']) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let containerHeight = 480;
let tableWidth = 0;
let tableGutter = 0;
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => containerHeight });
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() {
  return this.getAttribute('data-slot') === 'table-container' ? tableWidth : 0;
} });
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() {
  return this.getAttribute('data-slot') === 'table-container' ? tableWidth + tableGutter : 0;
} });
const resizeCallbacks = new Set();
globalThis.ResizeObserver = class {
  constructor(callback) { this.callback = callback; }
  observe() { resizeCallbacks.add(this.callback); }
  unobserve() { resizeCallbacks.delete(this.callback); }
  disconnect() { resizeCallbacks.delete(this.callback); }
};

const React = require('react');
const { render, renderHook, cleanup, act, fireEvent, waitFor } = require('@testing-library/react');
const { Provider } = require('react-redux');
const { configureStore } = require('@reduxjs/toolkit');
const tableViewerSlice = require('../src/store/tableViewerSlice');
const dataSourceSlice = require('../src/store/dataSourceSlice');
const { useTableViewer } = require('../src/hooks/useTableViewer');
const DataTable = require('../src/components/tableViewer/DataTable').default;
const DataViewer = require('../src/components/tableViewer/DataViewer').default;
const { TooltipProvider } = require('../src/components/ui/tooltip');
const { buildCustomerTree, flattenCustomerTree, sortCustomerTree } = require('../src/components/tableViewer/customerTree');
const { renderCustomerHierarchyCell } = require('../src/components/tableViewer/customerHierarchyCell');
const { CustomerTreeAction, CustomerTreeModal, useCustomerTreeDisplay } = require('../src/components/tableViewer/CustomerTreeControls');
const { compareReportRows, createReportRowMatcher } = require('../src/components/reports/reportViewUtils');
const { DataViewerProvider, useColumnSizing } = require('../src/components/tableViewer/DataViewerContext');
const { ColumnSizingMenu } = require('../src/components/tableViewer/ColumnSizingMenu');
const { ColumnVisibilityModal } = require('../src/components/columnVisibility/ColumnVisibilityModal');
const { applyColumnOrder, mergeColumnOrder } = require('../src/components/columnVisibility/columnLayout');
const { formatPricingPercentage } = require('../src/utils/pricingPercentage');
const { mapReportAliases } = require('../src/components/reports/reportCatalogUtils');
const { ReportControls } = require('../src/components/reports/ReportControls');
const { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem } = require('../src/components/ui/dropdown-menu');
const {
  buildReportColumns, buildReportGroupingOptions, getDefaultHiddenReportColumnKeys,
} = require('../src/components/reports/reportColumnUtils');
const { getLocaleTexts } = require('../src/i18n');
const storeHooks = require('../src/hooks/useStore');
const { ParamValueEditor } = require('../src/components/appModals/rowDetailModalComponents/ParamValueEditor');
const { CUSTOMER_COUNTRY_PARAM } = require('@ikxvxn/databi-sharedtypes');
const texts = getLocaleTexts().pages.dataViewer;
const columns = [
  { key: 'customer', label: 'Cliente', type: 'string' },
  { key: 'amount', label: 'Monto', type: 'number' },
];

test('column layout keeps moves and visibility as drafts until apply, including restore', (t) => {
  const animate = t.mock.fn(() => ({ cancel() {} }));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  t.after(() => { delete Element.prototype.animate; });
  const options = ['Codigo', 'Precio', 'IVA'].map(value => ({ value, label: value }));
  const selected = ['Codigo', 'Precio'];
  const savedOrder = ['Codigo', 'Precio', 'IVA'];
  const applied = [];
  let resets = 0;
  function Fixture() {
    const [open, setOpen] = React.useState(true);
    return React.createElement(React.Fragment, null,
      React.createElement('button', { onClick: () => setOpen(true) }, 'Abrir'),
      React.createElement(ColumnVisibilityModal, {
        open, onOpenChange: setOpen, options, selectedValues: selected, columnOrder: savedOrder,
        onApply: (...layout) => applied.push(layout), onReset: () => { resets++; },
        labels: getLocaleTexts().common.columnVisibility,
      }),
    );
  }
  const view = render(React.createElement(Fixture));
  const drag = (name, from, to) => {
    const source = view.getByTitle(`Arrastrar ${name}`);
    const list = source.parentElement.parentElement;
    list.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 240 });
    Array.from(list.children).forEach((row, index) => {
      row.getBoundingClientRect = () => ({
        top: Array.from(list.children).indexOf(row) * 40 +
          Number(row.style.transform.match(/translateY\((-?\d+)px\)/)?.[1] ?? 0),
        height: 36,
      });
      Object.defineProperties(row, {
        offsetTop: { configurable: true, value: index * 40 },
        offsetHeight: { configurable: true, value: 36 },
      });
    });
    source.setPointerCapture = () => {};
    const pointer = (type, clientY) => fireEvent(source, new MouseEvent(type, {
      bubbles: true, button: 0, clientX: 50, clientY,
    }));
    const bystander = list.children[to];
    pointer('pointerdown', 18 + from * 40);
    pointer('pointermove', 18 + to * 40);
    assert.equal(source.parentElement.style.transform, `translateY(${(to - from) * 40}px)`);
    assert.equal(bystander.style.transform, `translateY(${from > to ? 40 : -40}px)`);
    assert.equal(list.children[from], source.parentElement);
    pointer('pointermove', 18 + from * 40);
    assert.equal(bystander.style.transform, '');
    pointer('pointerup', 18 + to * 40);
    assert.equal(list.children[to], source.parentElement);
    assert.ok(Array.from(list.children).every(row => row.style.transform === ''));
  };
  drag('IVA', 2, 0);
  fireEvent.click(view.getByRole('button', { name: 'Cancelar' }));
  assert.deepEqual(applied, []);
  fireEvent.click(view.getByRole('button', { name: 'Abrir' }));
  drag('IVA', 2, 0);
  drag('Precio', 2, 1);
  assert.equal(animate.mock.callCount(), 0, 'completed drags leave no release animation over the next grab');
  fireEvent.click(view.getByRole('checkbox', { name: 'IVA' }));
  fireEvent.click(view.getByRole('button', { name: 'Aplicar' }));
  assert.deepEqual(applied, [[['Codigo', 'Precio', 'IVA'], ['IVA', 'Precio', 'Codigo']]]);
  fireEvent.click(view.getByRole('button', { name: 'Abrir' }));
  fireEvent.click(view.getByRole('button', { name: 'Restaurar predeterminadas' }));
  assert.equal(resets, 0);
  fireEvent.click(view.getByRole('button', { name: 'Aplicar' }));
  assert.equal(resets, 1);
});

test('column order reconciles dynamic report keys without losing columns from another view mode', () => {
  const combined = mergeColumnOrder(['a', 'pivot_x', 'b'], ['b', 'a', 'c']);
  assert.deepEqual(applyColumnOrder(['b', 'a', 'new'], key => key, combined), ['b', 'a', 'new']);
  assert.deepEqual(applyColumnOrder(['b', 'a', 'pivot_x'], key => key, combined), ['b', 'pivot_x', 'a']);
});

test('pricing parameter input shows percent without rescaling the stored value', () => {
  const changes = [];
  const view = render(React.createElement(ParamValueEditor, {
    vp: { name: 'VATRate', parameterType: 'numeric_continuous' }, value: 13,
    ariaLabel: 'Tasa de IVA', onChange: value => changes.push(value),
  }));
  const field = view.getByRole('spinbutton', { name: 'Tasa de IVA (%)' });
  assert.equal(field.value, '13');
  fireEvent.change(field, { target: { value: '20' } });
  assert.deepEqual(changes, [20]);
  assert.equal(formatPricingPercentage(13).replace(/\s/g, ''), '13%');
  assert.equal(formatPricingPercentage(0).replace(/\s/g, ''), '0%');
});

test('hierarchy settings allow manual expansion up to the selected level', () => {
  const family = (...path) => ({ customerFamilyPath: path.map(name => ({ key: name, name })) });
  const { roots, maxDepth } = buildCustomerTree([
    family('Sin hijos'),
    family('Principal', 'Hijo', 'Nieto', 'Bisnieto'),
    family('Principal', 'Otro hijo'),
  ], false);
  assert.equal(roots[0].name, 'Principal');
  assert.equal(maxDepth, 3);
  function Example() {
    const [depth, setDepth] = React.useState(null);
    const [open, setOpen] = React.useState(false);
    const tree = useCustomerTreeDisplay(roots, columns, depth !== null, depth ?? 0, 'fixture');
    return React.createElement(React.Fragment, null,
      React.createElement(DropdownMenu, null,
        React.createElement(DropdownMenuTrigger, null, 'Más acciones'),
        React.createElement(DropdownMenuContent, null,
          React.createElement(CustomerTreeAction, { onSelect: () => setOpen(true) }))),
      React.createElement(CustomerTreeModal, { open, onOpenChange: setOpen, depth, onApply: setDepth, maxDepth }),
      tree?.rows.map(row => React.createElement('div', { key: row.customerTreeNode },
        tree.columns[0].render(row.customerTreeNode, row))),
    );
  }
  const screen = render(React.createElement(Example));
  const choose = (value, button = 'Aplicar') => {
    fireEvent.keyDown(screen.getByRole('button', { name: 'Más acciones' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Vista jerárquica' }));
    assert.ok(screen.getByRole('dialog', { name: 'Vista jerárquica' }));
    assert.ok(screen.getByText(/Nivel máximo disponible en estos datos: 3\./));
    const select = screen.getByRole('combobox', { name: 'Nivel máximo' });
    assert.deepEqual([...select.options].map(option => option.value), ['table', '0', '1', '2', '3']);
    assert.deepEqual([...select.options].slice(1).map(option => option.label), ['Nivel 0', 'Nivel 1', 'Nivel 2', 'Nivel 3']);
    fireEvent.change(select, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: button }));
  };
  assert.equal(screen.queryByText('Principal'), null);
  choose('3', 'Cancelar');
  assert.equal(screen.queryByText('Principal'), null);
  choose('0');
  assert.ok(screen.getByText('Principal'));
  assert.equal(screen.queryByText('Hijo'), null);
  choose('1');
  assert.equal(screen.queryByText('Hijo'), null);
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Principal' }));
  assert.ok(screen.getByText('Hijo'));
  assert.equal(screen.queryByText('Nieto'), null);
  assert.equal(screen.queryByRole('button', { name: 'Expandir Hijo' }), null);
  choose('2');
  assert.equal(screen.queryByText('Hijo'), null);
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Principal' }));
  assert.equal(screen.queryByText('Nieto'), null);
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Hijo' }));
  assert.ok(screen.getByText('Nieto'));
  assert.ok(screen.getByText('Otro hijo'));
  assert.ok(screen.getByText('Sin hijos'));
  assert.equal(screen.queryByText('Bisnieto'), null);
  assert.equal(screen.getByRole('button', { name: 'Contraer Hijo' }).getAttribute('aria-expanded'), 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Contraer Principal' }));
  assert.equal(screen.queryByText('Hijo'), null);
  choose('3');
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Principal' }));
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Hijo' }));
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Nieto' }));
  assert.ok(screen.getByText('Bisnieto'));
  choose('table');
  assert.equal(screen.queryByText('Principal'), null);
});

test('sales rolls up only eligible rows and separates currencies and source identities', () => {
  const row = (source, currency, netSales, ...path) => ({
    currency, netSales, customerFamilyPath: path.map(name => ({ key: `${source}:${name}`, name })),
  });
  const rows = [
    row('a', 'CRC', 0.1, 'Principal', 'Hijo'),
    row('a', 'CRC', 0.2, 'Principal', 'Hijo', 'Nieto'),
    row('a', 'USD', 2, 'Principal', 'Hijo'),
    row('b', 'CRC', 8, 'Principal'),
    row('b', 'CRC', null, 'Principal', 'Hijo'),
  ];
  assert.equal(createReportRowMatcher({ filters: [], search: 'Principal' })(rows[0]), false);
  const { roots } = buildCustomerTree(rows, true);
  const collapsed = flattenCustomerTree(roots, 2, new Set(), true);
  assert.deepEqual(collapsed.map(node => [node.row.currency, node.row.netSales]), [
    ['CRC', 0.3], ['USD', 2], ['CRC', null],
  ]);
  const expanded = flattenCustomerTree(roots, 2, new Set([roots[0].key]), true);
  assert.equal(expanded[0].row.netSales, 0.3);
  assert.equal(expanded[1].row.netSales, 0.3);
  assert.equal(rows[0].netSales, 0.1);
});

test('hierarchy column cycles sorting before pagination and keeps children under their parent', () => {
  const family = (...path) => ({ customerFamilyPath: path.map(name => ({ key: name, name })) });
  const { roots } = buildCustomerTree([
    family('Ana'),
    family('Zoe', 'Beto'),
    family('Zoe', 'Tom'),
  ], false);

  function Example() {
    const [sort, setSort] = React.useState(null);
    const ordered = sort ? sortCustomerTree(roots, false, (left, right) => compareReportRows(left, right, sort)) : roots;
    const tree = useCustomerTreeDisplay(ordered.slice(0, 1), [], true, 1, 'fixture');
    return React.createElement(DataTable, props({
      columns: tree.columns.map(column => ({ ...column, type: 'string' })),
      data: tree.rows,
      enableSorting: true,
      sortData: false,
      sortStringColumns: true,
      sortStates: sort ? [sort] : [],
      onSortColumnChange: (key, direction) => setSort(direction ? { key, direction } : null),
    }));
  }

  const screen = render(React.createElement(Example));
  const clickSort = () => fireEvent.click(screen.getByRole('button', { name: /^Cliente:/ }));
  const visibleNames = () => [...screen.container.querySelectorAll('tbody tr')].map(row => row.textContent.trim());
  fireEvent.click(screen.getByRole('button', { name: 'Expandir Zoe' }));
  assert.deepEqual(visibleNames(), ['Zoe', 'Beto', 'Tom']);
  clickSort();
  assert.deepEqual(visibleNames(), ['Ana']);
  clickSort();
  assert.deepEqual(visibleNames(), ['Zoe', 'Tom', 'Beto']);
  clickSort();
  assert.deepEqual(visibleNames(), ['Zoe', 'Beto', 'Tom']);
  assert.deepEqual(flattenCustomerTree(
    sortCustomerTree(roots, false, (left, right) => compareReportRows(left, right, { key: 'customerTreeNode', direction: 'asc' })),
    1, new Set([roots[0].key]), false,
  ).map(node => node.name), ['Ana', 'Zoe', 'Beto', 'Tom']);
});

test('hierarchy sorting uses the displayed sales total for branches', () => {
  const row = (netSales, ...path) => ({
    currency: 'CRC', netSales, customerFamilyPath: path.map(name => ({ key: name, name })),
  });

  const { roots } = buildCustomerTree([row(40, 'Ana'), row(5, 'Beto'), row(50, 'Beto', 'Hijo')], true);
  const ordered = sortCustomerTree(roots, true, (left, right) =>
    compareReportRows(left, right, { key: 'netSales', direction: 'desc' }));
  assert.deepEqual(flattenCustomerTree(ordered, 1, new Set(), true).map(node => [node.name, node.row.netSales]), [
    ['Beto', 55], ['Ana', 40],
  ]);
});

test('hierarchy icons are the only tooltip triggers and expose the status on focus', async () => {
  const root = { key: 'a', name: 'Ana' };
  const child = { key: 'b', name: 'Beto' };
  const screen = render(React.createElement(TooltipProvider, { delayDuration: 0 }, React.createElement('div', null,
    renderCustomerHierarchyCell('Cliente principal', { customerHierarchyDepth: 0 }),
    renderCustomerHierarchyCell('Subcliente · Nivel 1', { customerFamilyPath: [root, child] }),
    renderCustomerHierarchyCell('Subcliente · Nivel 2', { customerHierarchyDepth: 2 }),
    renderCustomerHierarchyCell('Nivel 1 · Relación sin resolver', { customerHierarchyDepth: null }),
  )));

  assert.equal(screen.container.textContent, '12');
  assert.equal(screen.getAllByRole('button').length, 4);
  assert.ok(screen.getByRole('button', { name: 'Cliente principal' }).querySelector('.lucide-user-round'));
  assert.ok(screen.getByRole('button', { name: 'Nivel 1 · Relación sin resolver' }).querySelector('.lucide-circle-question-mark'));
  const levelIcon = screen.getByRole('button', { name: 'Subcliente · Nivel 2' });
  assert.equal(levelIcon.textContent, '2');
  fireEvent.focus(levelIcon);
  assert.equal((await screen.findByRole('tooltip')).textContent, 'Subcliente · Nivel 2');
});

function props(overrides = {}) {
  return {
    columns, data: [{ customer: 'Ana', amount: 10 }], loading: false,
    pageSize: 50, totalItems: 1, layoutKey: 'source:table:filter',
    emptyText: texts.noData, loadingText: texts.loadingText,
    boolLabels: { true: texts.boolTrue, false: texts.boolFalse },
    contentSized: true, fitContent: true,
    ...overrides,
  };
}
function widths(view) {
  return [...view.container.querySelectorAll('col')].map(column => column.style.width);
}
function resize(height) {
  act(() => {
    containerHeight = height;
    resizeCallbacks.forEach(callback => callback());
    window.dispatchEvent(new Event('resize'));
  });
}
afterEach(() => { cleanup(); containerHeight = 480; tableWidth = 0; tableGutter = 0; });

test('the incomplete marker stays on the first cell, including in the last row', () => {
  const view = render(React.createElement(DataTable, props({
    data: [
      { customer: 'Ana', amount: 10, missingRequiredParameters: ['contact'] },
      { customer: 'Berta', amount: 20, missingRequiredParameters: [] },
      { customer: 'Carmen', amount: 30, missingRequiredParameters: ['contact'] },
    ],
  })));
  const marker = 'inset-shadow-[4px_0_0_var(--color-amber-500)]';
  const rows = [...view.container.querySelectorAll('tbody tr')];
  assert.deepEqual(rows.map(row => [...row.cells].map(cell => cell.classList.contains(marker))), [
    [true, false],
    [false, false],
    [true, false],
  ]);
});

test('column sizing updates only its consumers without rerendering the screen or formatting cells', () => {
  const locale = getLocaleTexts();
  let screenRenders = 0;
  let formattedValues = 0;
  function SizingControl() {
    const { fitted, onFittedChange } = useColumnSizing();
    return React.createElement('button', { onClick: () => onFittedChange(!fitted) },
      fitted ? locale.common.columnSizing.release : locale.common.columnSizing.fit);
  }
  function Screen() {
    screenRenders += 1;
    return React.createElement(DataViewerProvider, null,
      React.createElement(SizingControl),
      React.createElement(DataViewer, {
        ...props({ columns: [{ key: 'name', label: 'Nombre', type: 'string', render: value => {
          formattedValues += 1;
          return value;
        } }], data: [{ name: 'Ana' }] }),
        pagination: { currentPage: 1, totalPages: 1, onPageChange: () => {},
          ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
          nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage },
      }));
  }
  const view = render(React.createElement(Screen));
  const fittedWidths = widths(view);
  const initialCalls = formattedValues;
  fireEvent.click(view.getByRole('button', { name: locale.common.columnSizing.release }));
  assert.notDeepEqual(widths(view), fittedWidths);
  fireEvent.click(view.getByRole('button', { name: locale.common.columnSizing.fit }));
  assert.deepEqual(widths(view), fittedWidths);
  assert.equal(screenRenders, 1);
  assert.equal(formattedValues, initialCalls);
});

test('unrelated viewer renders do not rerender the table when boolean labels have unchanged values', () => {
  const locale = getLocaleTexts();
  let availabilityChecks = 0;
  const stableColumns = [
    { key: 'name', label: 'Nombre', type: 'string' },
    { key: 'active', label: 'Activo', type: 'boolean' },
  ];
  const data = [{ name: 'Ana', active: true }];
  const onPageChange = () => {};
  const onRowDetail = () => {};
  const isRowDetailAvailable = () => { availabilityChecks += 1; return true; };
  function Screen() {
    const [count, setCount] = React.useState(0);
    const [label, setLabel] = React.useState('Sí');
    return React.createElement(React.Fragment, null,
      React.createElement('button', { onClick: () => setCount(count + 1) }, `Update ${count}`),
      React.createElement('button', { onClick: () => setLabel('Verdadero') }, 'Change label'),
      React.createElement(TooltipProvider, { delayDuration: 0 },
        React.createElement(DataViewer, {
          ...props({ columns: stableColumns, data, onRowDetail, isRowDetailAvailable,
            boolLabels: { true: label, false: 'No' } }),
          pagination: { currentPage: 1, totalPages: 1, onPageChange,
            ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
            nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage },
        })));
  }
  const view = render(React.createElement(Screen));
  const initialChecks = availabilityChecks;
  fireEvent.click(view.getByRole('button', { name: 'Update 0' }));
  assert.equal(availabilityChecks, initialChecks);
  assert.ok(view.getByText('Ana'));
  fireEvent.click(view.getByRole('button', { name: 'Change label' }));
  assert.ok(view.getByText('Verdadero'));
});

test('a nested viewer can start with unfitted columns independently of its parent', () => {
  const locale = getLocaleTexts();
  function SizingControl({ label }) {
    const { fitted, onFittedChange } = useColumnSizing();
    return React.createElement('button', { onClick: () => onFittedChange(!fitted) },
      `${label}: ${fitted}`);
  }
  const view = render(React.createElement(DataViewerProvider, null,
    React.createElement(SizingControl, { label: 'page' }),
    React.createElement(DataViewerProvider, { defaultFitted: false },
      React.createElement(SizingControl, { label: 'modal' }),
      React.createElement(DataViewer, {
        ...props({ columns: [{ key: 'name', label: 'Nombre', type: 'string' }], data: [{ name: 'Ana' }] }),
        pagination: { currentPage: 1, totalPages: 1, onPageChange: () => {},
          ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
          nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage },
      }))));
  const unfittedWidths = widths(view);
  assert.deepEqual(unfittedWidths, ['256px']);
  fireEvent.click(view.getByRole('button', { name: 'page: true' }));
  assert.ok(view.getByRole('button', { name: 'modal: false' }));
  assert.deepEqual(widths(view), unfittedWidths);
  fireEvent.click(view.getByRole('button', { name: 'modal: false' }));
  assert.ok(view.getByRole('button', { name: 'page: false' }));
  assert.ok(view.getByRole('button', { name: 'modal: true' }));
  assert.notDeepEqual(widths(view), unfittedWidths);
});

for (const indicatorPosition of [undefined, 'right']) {
  test(`menu checkboxes position the indicator (${indicatorPosition ?? 'left by default'})`, () => {
    const label = getLocaleTexts().pages.clientReports.totalOptions.CRC;
    const view = render(React.createElement(DropdownMenu, { defaultOpen: true, modal: false },
      React.createElement(DropdownMenuTrigger, null, label),
      React.createElement(DropdownMenuContent, null,
        React.createElement(DropdownMenuCheckboxItem, { checked: true, indicatorPosition }, label))));
    const item = view.getByRole('menuitemcheckbox', { name: label });
    const side = indicatorPosition ?? 'left';
    assert.equal(item.getAttribute('aria-checked'), 'true');
    assert.ok(item.firstElementChild.classList.contains(`${side}-2`));
    assert.ok(item.classList.contains(side === 'right' ? 'pr-8' : 'pl-8'));
    assert.equal(item.hasAttribute('indicatorPosition'), false);
  });
}

test('shared column controls keep their menu and focus when toggled', () => {
  const labels = getLocaleTexts().common;
  const view = render(React.createElement(DataViewerProvider, null,
    React.createElement(DropdownMenu, { defaultOpen: true, modal: false },
      React.createElement(DropdownMenuTrigger, null, labels.viewerMenu),
      React.createElement(DropdownMenuContent, null,
        React.createElement(ColumnSizingMenu, { labels, showLabel: false, showActionColumnControl: true })))));
  const sizing = view.getByRole('menuitem', { name: labels.columnSizing.release });
  act(() => sizing.focus());
  fireEvent.click(sizing);
  assert.equal(view.getByRole('menuitem', { name: labels.columnSizing.fit }), sizing);
  assert.equal(document.activeElement, sizing);
  const pin = view.getByRole('menuitem', { name: labels.stickyActionColumn.release });
  act(() => pin.focus());
  fireEvent.click(pin);
  assert.equal(view.getByRole('menuitem', { name: labels.stickyActionColumn.pin }), pin);
  assert.equal(document.activeElement, pin);
});

test('controls show the report heading only when a report is selected', () => {
  const labels = getLocaleTexts().pages.clientReports;
  const controlProps = { id: 'controls', showText: labels.showControls, hideText: labels.hideControls };
  const view = render(React.createElement(ReportControls, controlProps));
  assert.equal(view.container.querySelector('p'), null);
  assert.equal(view.container.querySelector('.lucide-notepad-text'), null);
  assert.ok(view.getByRole('button', { name: labels.hideControls }));
  view.rerender(React.createElement(ReportControls, { ...controlProps, title: labels.title }));
  assert.ok(view.getByText(labels.title));
  assert.ok(view.container.querySelector('.lucide-notepad-text'));
  view.rerender(React.createElement(ReportControls, controlProps));
  assert.equal(view.container.querySelector('p'), null);
});

test('controls animate locally without rendering their screen or children again', () => {
  const labels = getLocaleTexts().pages.clientReports;
  let screenRenders = 0;
  let childRenders = 0;
  function Child() {
    childRenders += 1;
    return React.createElement('input', { defaultValue: 'unchanged' });
  }
  function Screen() {
    screenRenders += 1;
    return React.createElement(ReportControls, { id: 'controls', title: labels.title,
      showText: labels.showControls, hideText: labels.hideControls }, React.createElement(Child));
  }
  const view = render(React.createElement(Screen));
  fireEvent.click(view.getByRole('button', { name: labels.hideControls }));
  const controls = view.container.querySelector('#controls');
  assert.equal(controls.getAttribute('data-state'), 'closed');
  assert.equal(controls.getAttribute('aria-hidden'), 'true');
  assert.equal(controls.hasAttribute('inert'), true);
  fireEvent.click(view.getByRole('button', { name: labels.showControls }));
  assert.equal(controls.getAttribute('data-state'), 'open');
  assert.equal(view.getByRole('textbox').value, 'unchanged');
  assert.equal(screenRenders, 1);
  assert.equal(childRenders, 1);
});

test('shared viewer keeps pagination inside the border and outside the scrolling area', () => {
  const locale = getLocaleTexts();
  const pagination = {
    currentPage: 1, totalPages: 0, onPageChange: () => {},
    ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
    nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage,
  };
  const initial = { ...props({ data: [], loading: true, totalItems: 0 }), pagination };
  const view = render(React.createElement(DataViewer, initial));
  assert.equal(view.queryByRole('table'), null);
  assert.ok(view.getByRole('link', { name: `${pagination.goToPageText} 1` }));
  assert.ok(view.getByText(texts.loadingText));
  const loaded = { ...initial, loading: false, data: [{ customer: 'Ana', amount: 10 }], totalItems: 120,
    pagination: { ...pagination, totalPages: 3 } };
  view.rerender(React.createElement(DataViewer, loaded));
  const navigation = view.getByRole('navigation', { name: pagination.ariaLabel });
  const scrollArea = view.getByRole('table').closest('.overflow-auto');
  assert.ok(scrollArea);
  assert.equal(navigation.closest('.border'), scrollArea.parentElement);
  assert.equal(scrollArea.contains(navigation), false);

  const initialWidths = widths(view);
  view.rerender(React.createElement(DataViewer, { ...loaded, loading: true, data: [],
    pagination: { ...loaded.pagination, currentPage: 2 } }));
  assert.deepEqual(widths(view), initialWidths);
  assert.equal(view.getAllByRole('columnheader').length, 2);
  assert.equal(view.container.querySelectorAll('tbody tr').length, 50);
  assert.equal(view.getByRole('link', { name: `${pagination.goToPageText} 2` }).getAttribute('aria-current'), 'page');
  assert.equal(view.getByRole('link', { name: pagination.nextText }).getAttribute('aria-disabled'), 'true');
});

test('shared viewer hides population controls when the table has no parameters', () => {
  const locale = getLocaleTexts();
  const pagination = {
    currentPage: 1, totalPages: 1, onPageChange: () => {},
    ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
    nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage,
  };
  const view = render(React.createElement(DataViewer, {
    ...props({ pagination, population: {
      parameters: [],
      selectedParameterId: '',
      onParameterChange: () => {},
      rowKeyField: 'id',
      selectedRowKeys: new Set(),
      onRowSelectionChange: () => {},
      onSelectAllRows: () => {},
      onCellCommit: async () => {},
      onApplyValue: async () => {},
      busy: false,
      labels: {
        parameter: 'Parámetro a poblar',
        parameterPlaceholder: 'Seleccione',
        applyValue: 'Aplicar valor',
        applying: 'Aplicando',
        selected: count => `${count} seleccionados`,
        valuePlaceholder: 'Valor',
      },
    } }),
  }));
  assert.equal(view.queryByText('Parámetro a poblar'), null);
  assert.equal(view.queryByRole('checkbox'), null);
});

test('shared viewer shows parameter loading state before population controls', () => {
  const locale = getLocaleTexts();
  const pagination = {
    currentPage: 1, totalPages: 1, onPageChange: () => {},
    ariaLabel: texts.pagination.ariaLabel, previousText: locale.common.previous,
    nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage,
  };
  const view = render(React.createElement(DataViewer, {
    ...props({ pagination, population: {
      parameters: [],
      loading: true,
      selectedParameterId: '',
      onParameterChange: () => {},
      rowKeyField: 'id',
      selectedRowKeys: new Set(),
      onRowSelectionChange: () => {},
      onSelectAllRows: () => {},
      onCellCommit: async () => {},
      onApplyValue: async () => {},
      busy: false,
      labels: {
        parameter: 'Parámetro a poblar',
        parameterPlaceholder: 'Seleccione',
        applyValue: 'Aplicar valor',
        applying: 'Aplicando',
        loading: 'Cargando parámetros...',
        selected: count => `${count} seleccionados`,
        valuePlaceholder: 'Valor',
      },
    } }),
  }));
  assert.ok(view.getByRole('status'));
  assert.equal(view.getByText('Cargando parámetros...').textContent, 'Cargando parámetros...');
  assert.equal(view.queryByText('Parámetro a poblar'), null);
});

test('initial loads have no mock columns, including known schemas and empty results', () => {
  const initial = props({ data: [], loading: true, totalItems: 0 });
  const view = render(React.createElement(DataTable, initial));
  assert.equal(view.queryByRole('table'), null);
  assert.ok(view.getByText(texts.loadingText));
  assert.equal(view.container.querySelector('[data-slot="skeleton"]'), null);
  view.rerender(React.createElement(DataTable, { ...initial, loading: false }));
  assert.ok(view.getByText(texts.noData));
  view.rerender(React.createElement(DataTable, initial));
  assert.equal(view.container.querySelector('[data-slot="skeleton"]'), null);
});

test('confirmed layouts preserve headers and widths and paginate with a full page of skeletons', () => {
  const initial = props({ totalItems: 120, data: Array.from({ length: 50 }, () => ({ customer: 'Ana', amount: 10 })) });
  const view = render(React.createElement(DataTable, initial));
  const originalWidths = widths(view);
  view.rerender(React.createElement(DataTable, { ...initial, data: [], loading: true }));
  assert.equal(view.getAllByRole('columnheader').length, 2);
  assert.equal(view.container.querySelectorAll('tbody tr').length, 50);
  assert.equal(view.container.querySelectorAll('[data-slot="skeleton"]').length, 100);
  assert.deepEqual(widths(view), originalWidths);
  resize(180);
  assert.equal(view.container.querySelectorAll('tbody tr').length, 50);
  view.rerender(React.createElement(DataTable, { ...initial, data: [{ customer: 'Nombre de cliente mucho más largo', amount: 999999999 }] }));
  assert.deepEqual(widths(view), originalWidths);
  view.rerender(React.createElement(DataTable, { ...initial, loading: true, layoutKey: 'other-filter' }));
  assert.equal(view.queryByRole('table'), null);
});

test('single-page reloads use the available height and never exceed the confirmed count', () => {
  const initial = props({ totalItems: 20, data: Array.from({ length: 20 }, () => ({ customer: 'Ana', amount: 10 })) });
  const view = render(React.createElement(DataTable, initial));
  resize(300);
  view.rerender(React.createElement(DataTable, { ...initial, data: [], loading: true }));
  assert.equal(view.container.querySelectorAll('tbody tr').length, 6);
  resize(186);
  assert.equal(view.container.querySelectorAll('tbody tr').length, 3);
  resize(2000);
  assert.equal(view.container.querySelectorAll('tbody tr').length, 20);
});

test('overflow tooltips reuse formatted aging invoice numbers, never their raw JSON', async () => {
  const invoiceColumns = buildReportColumns({
    key: 'accounts-receivable-aging', parameters: [],
    columns: [{ key: 'invoices', label: 'Facturas', type: 'string' }],
  }, [], new Intl.NumberFormat('es-CR'));
  const invoiceNumbers = '0000015756, 0000015757';
  const view = render(React.createElement(DataTable, props({
    columns: invoiceColumns,
    data: [{ invoices: [{ number: '0000015756', balance: 10 }, { number: '0000015757', balance: 20 }] }],
  })));
  const trigger = view.getByText(invoiceNumbers);
  Object.defineProperty(trigger, 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(trigger, 'clientWidth', { configurable: true, value: 100 });
  fireEvent.focus(trigger);
  await waitFor(() => assert.equal(view.getByRole('tooltip').textContent, invoiceNumbers));
  assert.equal(view.container.querySelector('[title]'), null);
  assert.equal(document.body.textContent.includes('balance'), false);
});

for (const approximate of [false, true]) {
  test(`consolidated total keeps calculation help next to its label (approximate: ${approximate})`, async () => {
    const reportTexts = getLocaleTexts().pages.clientReports;
    const label = approximate
      ? reportTexts.consolidatedHomeCurrencyApproximate
      : reportTexts.consolidatedHomeCurrency;
    const description = approximate
      ? reportTexts.consolidatedHomeCurrencyApproximateCalculation(reportTexts.consolidatedHomeCurrencyCalculation)
      : reportTexts.consolidatedHomeCurrencyCalculation;
    const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
      React.createElement(DataTable, props({
        summaryRows: [{ rowType: 'summary', customer: label, amount: 100,
          _summaryDescription: description }],
      }))));
    const info = view.getByRole('button', { name: texts.calculationHelp(label) });
    const labelWrapper = info.previousElementSibling;
    assert.equal(labelWrapper.textContent, label);
    assert.equal(labelWrapper.classList.contains('flex-1'), false);
    assert.equal(info.parentElement.classList.contains('inline-flex'), true);
    assert.equal(info.parentElement.classList.contains('max-w-full'), true);
    fireEvent.focus(info);
    await waitFor(() => assert.equal(view.getByRole('tooltip').textContent, description));
    const tooltip = view.container.ownerDocument.querySelector('[data-slot="tooltip-content"]');
    assert.equal(tooltip.classList.contains('whitespace-normal'), true);
    assert.equal(tooltip.classList.contains('w-max'), true);
    assert.equal(tooltip.classList.contains('max-w-[calc(100vw-2rem)]'), true);
    assert.equal(tooltip.classList.contains('text-wrap'), true);
    assert.equal(tooltip.classList.contains('max-w-sm'), false);
  });
}

test('text without overflow does not open a tooltip', () => {
  const view = render(React.createElement(DataTable, props()));
  fireEvent.focus(view.getByText('Ana'));
  assert.equal(view.queryByRole('tooltip'), null);
});

test('an empty 32-row sample uses only the header width even when later rows contain data', () => {
  const view = render(React.createElement(DataTable, props({
    columns: [{ key: 'empty', label: 'Campo', type: 'string' }],
    totalItems: 50,
    data: Array.from({ length: 50 }, (_, index) => ({ empty: index < 32 ? [null, undefined, '', '   '][index % 4] : 'Texto muy largo fuera de la muestra' })),
  })));
  assert.equal(parseFloat(widths(view)[0]), (5 + 3) * 7.2 + 48);
});

test('sizing modes reuse the first sample and toggling back restores its widths', () => {
  let renderCalls = 0;
  const initial = props({
    columns: [{ key: 'customer', label: 'Cliente', type: 'string', render(value) { renderCalls += 1; return value; } }],
    data: Array.from({ length: 50 }, () => ({ customer: 'Ana' })), totalItems: 120,
  });
  const view = render(React.createElement(DataTable, initial));
  const fitted = widths(view);
  renderCalls = 0;
  view.rerender(React.createElement(DataTable, { ...initial, fitColumnWidths: false }));
  assert.equal(parseFloat(widths(view)[0]), 256);
  assert.equal(renderCalls, 0);
  view.rerender(React.createElement(DataTable, { ...initial, loading: true, data: [] }));
  assert.deepEqual(widths(view), fitted);
});

test('grand totals reserve their formatted width in both sizing modes and during pagination', () => {
  const formattedTotal = '₡123 456 789 012 345,67';
  const initial = props({
    columns: [{ key: 'amount', label: 'Monto', type: 'number', render: value => value }],
    data: [{ amount: '₡1,00' }], totalItems: 120,
    summaryRows: [{ rowType: 'summary', amount: formattedTotal }],
  });
  const view = render(React.createElement(DataTable, initial));
  const fitted = widths(view);
  assert.ok(parseFloat(fitted[0]) >= formattedTotal.length * 8 + 24);
  view.rerender(React.createElement(DataTable, { ...initial, fitColumnWidths: false }));
  assert.ok(parseFloat(widths(view)[0]) >= formattedTotal.length * 8 + 24);
  view.rerender(React.createElement(DataTable, { ...initial, loading: true, data: [], summaryRows: [] }));
  assert.deepEqual(widths(view), fitted);
});

test('detail controls use the same row density as report cells', () => {
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({ onRowDetail() {} }))));
  const row = view.container.querySelector('tbody tr');
  const button = view.getByRole('button', { name: texts.rowDetailTooltip });
  assert.ok(row.classList.contains('h-[37px]'));
  assert.ok(button.classList.contains('!size-7'));
  assert.equal(button.classList.contains('p-1'), false);
});

test('short currency values reserve three extra header characters and logical-rule icon space', () => {
  const initial = props({
    columns: [{ key: 'currency', label: 'Moneda', type: 'string' }],
    data: [{ currency: 'CRC' }], enableSorting: true, sortStringColumns: true,
  });
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, initial)));
  const fittedWidth = parseFloat(widths(view)[0]);
  assert.equal(fittedWidth, (6 + 3) * 7.2 + 48);
  view.rerender(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, { ...initial,
      layoutKey: 'currency-with-rule',
      columns: [{ ...initial.columns[0], logicalExpression: 'currency' }],
    })));
  assert.equal(parseFloat(widths(view)[0]), fittedWidth + 20);
});

test('generated columns and auxiliary actions retain minimum widths in every sizing and loading mode', () => {
  const initial = props({
    columns: [{ key: 'generated', label: '', type: 'string' }],
    data: [{ generated: null }], totalItems: 120, onRowDetail() {},
  });
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, initial)));
  for (const mode of [true, false]) {
    view.rerender(React.createElement(TooltipProvider, { delayDuration: 0 },
      React.createElement(DataTable, { ...initial, fitColumnWidths: mode })));
    assert.ok(parseFloat(widths(view)[0]) >= 80);
    assert.equal(parseFloat(widths(view)[1]), 96);
    assert.equal(view.getAllByRole('columnheader')[1].textContent, texts.actions);
    assert.ok(view.getAllByRole('columnheader')[1].classList.contains('min-w-24'));
    assert.ok(view.container.querySelector('tbody tr td:last-child').classList.contains('min-w-24'));
    view.rerender(React.createElement(TooltipProvider, { delayDuration: 0 },
      React.createElement(DataTable, {
        ...initial, fitColumnWidths: mode, loading: true, data: [],
      })));
    assert.equal(parseFloat(widths(view)[1]), 96);
    assert.ok(view.container.querySelector('tbody tr td:last-child').classList.contains('min-w-24'));
  }
});

test('column growth stays within the available viewport and the fixed separator follows scrolling', () => {
  tableWidth = 1383;
  tableGutter = 15;
  const logColumns = [
    { key: 'date', label: 'Fecha' }, { key: 'time', label: 'Hora' },
    { key: 'category', label: 'Tipo' }, { key: 'action', label: 'Acción' },
    { key: 'actor', label: 'Usuario' }, { key: 'entity', label: 'Recurso' },
    { key: 'details', label: 'Detalles' },
  ];
  const rows = [{ date: '1/12/2026', time: '1:49:36 a. m.', category: 'Rol',
    action: 'Actualización', actor: 'Dylan Rodriguez Barboza 2', entity: 'Matriz de permisos', details: '✓' }];
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: logColumns, data: rows,
      onRowDetail() {}, fitColumnWidths: true,
    }))));
  const sumWidths = () => widths(view).reduce((sum, width) => sum + parseFloat(width), 0);
  assert.ok(sumWidths() <= tableWidth + 0.001);
  const actionHeader = view.container.querySelector('[data-action-column]');
  assert.ok(actionHeader);
  assert.ok(actionHeader.classList.contains('shadow-[inset_1px_0_0_var(--border)]'));
  assert.equal(view.container.querySelector('[data-slot="action-column-separator"]'), null);
  tableWidth = 500;
  act(() => resizeCallbacks.forEach(callback => callback()));
  assert.ok(sumWidths() > tableWidth);
  view.rerender(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: logColumns, data: rows,
      onRowDetail() {}, fitColumnWidths: true, stickyActionColumn: false,
    }))));
  assert.equal(view.container.querySelector('[data-action-column]').classList.contains('border-l'), true);
  assert.equal(view.container.querySelector('[data-slot="action-column-separator"]'), null);
});

test('measures the table after an initial loading state', () => {
  tableWidth = 1383;
  const initial = props({ data: [], loading: true, onRowDetail() {} });
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, initial)));
  assert.equal(view.container.querySelector('[data-slot="table-container"]'), null);
  view.rerender(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, { ...initial, data: [{ customer: 'Ana', amount: 10 }], loading: false })));
  assert.equal(widths(view).reduce((sum, width) => sum + parseFloat(width), 0), tableWidth);
  assert.ok(view.container.querySelector('[data-action-column]').classList.contains('shadow-[inset_1px_0_0_var(--border)]'));
});

test('column width changes do not animate', () => {
  const view = render(React.createElement(DataTable, props()));
  const table = view.getByRole('table');
  assert.equal(table.style.width, '1px');
  assert.equal(table.classList.contains('transition-[width]'), false);
  assert.ok(table.classList.contains('min-w-full'));
  for (const column of view.container.querySelectorAll('col')) {
    assert.equal(column.classList.contains('transition-[width]'), false);
  }
});

test('memoized cells still update when rows or translated boolean labels change', () => {
  const initial = props({
    columns: [{ key: 'enabled', label: 'Activo', type: 'boolean' }],
    data: [{ enabled: true }],
  });
  const view = render(React.createElement(DataTable, initial));
  assert.ok(view.getByText(initial.boolLabels.true));
  view.rerender(React.createElement(DataTable, { ...initial, boolLabels: { true: 'Verdadero', false: 'Falso' } }));
  assert.ok(view.getByText('Verdadero'));
  view.rerender(React.createElement(DataTable, { ...initial, data: [{ enabled: false }] }));
  assert.ok(view.getByText(initial.boolLabels.false));
});

test('container animations update skeleton capacity only after resizing settles', async () => {
  const initial = props({ totalItems: 20, data: Array.from({ length: 20 }, () => ({ customer: 'Ana', amount: 10 })) });
  const view = render(React.createElement(DataTable, initial));
  resize(300);
  view.rerender(React.createElement(DataTable, { ...initial, loading: true, data: [] }));
  assert.equal(view.container.querySelectorAll('tbody tr').length, 6);
  await act(async () => { await new Promise(resolve => requestAnimationFrame(resolve)); });
  act(() => {
    for (const height of [190, 205, 224]) {
      containerHeight = height;
      resizeCallbacks.forEach(callback => callback());
    }
  });
  assert.equal(view.container.querySelectorAll('tbody tr').length, 6);
  await waitFor(() => assert.equal(view.container.querySelectorAll('tbody tr').length, 4));
});

function cachedViewerStore() {
  const state = tableViewerSlice.default(undefined, { type: 'init' });
  const tableCache = {};
  const schemaCache = {};
  const schemaFetchedAt = {};
  for (const tableName of ['Invoice', 'Customer', 'Items']) {
    schemaCache[`db:${tableName}`] = tableName === 'Items'
      ? [{ name: 'ItemType', type: 'string' }]
      : [{ name: 'name', type: 'string' }];
    schemaFetchedAt[`db:${tableName}`] = Date.now();
    for (const page of [1, 2]) {
      tableCache[tableViewerSlice.getTableCacheKey({ externalDbId: 'db', tableName, page, limit: 50 })] = {
        data: tableName === 'Items' ? [{ ItemType: 'inventory_assembly' }] : [{ name: `${tableName}-${page}` }],
        lastFetched: Date.now(),
        pagination: { page, limit: 50, totalItems: 100, totalPages: 2, hasNextPage: page === 1, hasPrevPage: page === 2 },
      };
    }
  }
  return configureStore({
    reducer: { tableViewer: tableViewerSlice.default, dataSources: dataSourceSlice.default },
    preloadedState: {
      tableViewer: { ...state, tableCache, schemaCache, schemaFetchedAt },
      dataSources: {
        ...dataSourceSlice.default(undefined, { type: 'init' }),
        items: [{
          id: 'db', name: 'Source', typeOfOrigin: -1,
          tables: [
            { name: 'Invoice', lastSync: '2026-06-29T21:19:51.000Z' },
            { name: 'Customer', lastSync: '2026-07-01T12:00:00.000Z' },
          ],
        }],
      },
    },
  });
}

test('QuickBooks customer hierarchy is visible in the viewer and reports, not a grouping option', async () => {
  const store = cachedViewerStore();
  const view = renderHook(({ tableName }) => useTableViewer({
    externalDbId: 'db', sourceKey: 'quickbooks_desktop', tableName, limit: 50,
  }), {
    initialProps: { tableName: 'Customer' },
    wrapper: ({ children }) => React.createElement(Provider, { store }, children),
  });
  await waitFor(() => assert.equal(view.result.current.columns[0]?.key, 'customerHierarchy'));
  view.rerender({ tableName: 'Invoice' });
  await waitFor(() => assert.ok(view.result.current.columns.some(column => column.key === 'name')));
  assert.ok(!view.result.current.columns.some(column => column.key === 'customerHierarchy'));

  const report = { key: 'customer-list', columns: [{ key: 'customerHierarchy', label: 'Jerarquía del cliente' }] };
  assert.deepEqual(getDefaultHiddenReportColumnKeys(report, 'quickbooks_desktop'), []);
  assert.deepEqual(buildReportGroupingOptions(report, [], 'Moneda'), []);
});

test('last synchronization survives an uncached page and follows the selected table, not fetch time', async t => {
  const store = cachedViewerStore();
  let resolvePage;
  t.mock.method(require('../src/api/tableDataService'), 'fetchTableData',
    () => new Promise(resolve => { resolvePage = resolve; }));
  const view = renderHook(({ tableName }) => useTableViewer({
    externalDbId: 'db', tableName, limit: 50,
  }), {
    initialProps: { tableName: 'Invoice' },
    wrapper: ({ children }) => React.createElement(Provider, { store }, children),
  });
  await waitFor(() => assert.equal(view.result.current.loading, false));
  const syncDate = '2026-06-29T21:19:51.000Z';
  assert.equal(new Date(view.result.current.lastSync).toISOString(), syncDate);
  const originalColumns = view.result.current.columns;
  act(() => view.result.current.goToPage(3));
  assert.equal(view.result.current.loading, true);
  assert.deepEqual(view.result.current.data, []);
  assert.equal(new Date(view.result.current.lastSync).toISOString(), syncDate);
  assert.equal(view.result.current.columns, originalColumns);
  await act(async () => resolvePage({
    data: [{ name: 'Invoice-3' }],
    pagination: { page: 3, limit: 50, totalItems: 101, totalPages: 3, hasNextPage: false, hasPrevPage: true },
  }));
  await waitFor(() => assert.equal(view.result.current.loading, false));
  assert.equal(view.result.current.data[0].name, 'Invoice-3');
  assert.equal(new Date(view.result.current.lastSync).toISOString(), syncDate);
  assert.equal(view.result.current.columns, originalColumns);
  act(() => view.result.current.goToPage(1));
  await waitFor(() => assert.equal(view.result.current.loading, false));
  assert.equal(new Date(view.result.current.lastSync).toISOString(), syncDate);
  view.rerender({ tableName: 'Customer' });
  assert.equal(new Date(view.result.current.lastSync).toISOString(), '2026-07-01T12:00:00.000Z');
  act(() => store.dispatch(dataSourceSlice.updateDataSource({
    id: 'db', tables: [{ name: 'Customer', lastSync: '2026-12-17T18:00:00.000Z' }],
  })));
  assert.equal(new Date(view.result.current.lastSync).toISOString(), '2026-12-17T18:00:00.000Z');
  view.rerender({ tableName: '' });
  assert.equal(view.result.current.lastSync, null);
});

test('an unrelated pending query does not hide or rerender the active viewer', async () => {
  const store = cachedViewerStore();
  let renders = 0;
  const view = renderHook(() => {
    renders += 1;
    return useTableViewer({ externalDbId: 'db', tableName: 'Invoice', limit: 50 });
  }, { wrapper: ({ children }) => React.createElement(Provider, { store }, children) });
  await waitFor(() => assert.equal(view.result.current.loading, false));
  const settledRenders = renders;
  act(() => store.dispatch(tableViewerSlice.loadTableData.pending('unrelated', {
    externalDbId: 'db', tableName: 'Customer', page: 3, limit: 50,
  })));
  assert.equal(view.result.current.loading, false);
  assert.equal(view.result.current.data[0].name, 'Invoice-1');
  assert.equal(renders, settledRenders);
});

test('refreshing rows preserves columns without fetching the unchanged schema', async t => {
  const store = cachedViewerStore();
  const services = require('../src/api/tableDataService');
  const schemaRequest = t.mock.method(services, 'fetchTableSchema', async () => ({
    params: [{ name: 'name', type: 'string' }],
  }));
  t.mock.method(services, 'fetchTableData', async () => ({
    data: [{ name: 'Updated invoice' }],
    pagination: { page: 1, limit: 50, totalItems: 100, totalPages: 2, hasNextPage: true, hasPrevPage: false },
  }));
  const view = renderHook(() => useTableViewer({
    externalDbId: 'db', tableName: 'Invoice', limit: 50,
  }), { wrapper: ({ children }) => React.createElement(Provider, { store }, children) });
  await waitFor(() => assert.equal(view.result.current.loading, false));
  const originalColumns = view.result.current.columns;
  act(() => view.result.current.refresh());
  assert.equal(view.result.current.columns, originalColumns);
  await waitFor(() => assert.equal(view.result.current.loading, false));
  assert.equal(view.result.current.data[0].name, 'Updated invoice');
  assert.equal(view.result.current.columns, originalColumns);
  assert.equal(schemaRequest.mock.callCount(), 0);
});

test('el visor traduce el tipo de artículo sin cambiar el valor de la fila', async () => {
  const store = cachedViewerStore();
  const { result } = renderHook(() => useTableViewer({
    externalDbId: 'db', tableName: 'Items', sourceKey: 'quickbooks_desktop', limit: 50,
  }), { wrapper: ({ children }) => React.createElement(Provider, { store }, children) });
  await waitFor(() => assert.equal(result.current.loading, false));
  const { columns, data } = result.current;
  const view = render(React.createElement(DataTable, props({ columns, data, totalItems: 1 })));
  assert.ok(view.getByText('Tipo de artículo'));
  assert.ok(view.getByText('Ensamblaje de inventario'));
  assert.equal(data[0].ItemType, 'inventory_assembly');
});

test('cached tables and pages present rows immediately without flashing loading or requesting data again', async () => {
  const store = cachedViewerStore();
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests += 1; throw new Error('Unexpected cache miss'); };
  try {
    const view = renderHook(({ tableName }) => useTableViewer({ externalDbId: 'db', tableName, limit: 50 }), {
      initialProps: { tableName: 'Invoice' },
      wrapper: ({ children }) => React.createElement(Provider, { store }, children),
    });
    assert.equal(view.result.current.loading, false);
    assert.equal(view.result.current.data[0].name, 'Invoice-1');
    act(() => view.result.current.goToPage(2));
    assert.equal(view.result.current.loading, false);
    assert.equal(view.result.current.data[0].name, 'Invoice-2');
    view.rerender({ tableName: 'Customer' });
    assert.equal(view.result.current.loading, false);
    assert.equal(view.result.current.data[0].name, 'Customer-1');
    view.rerender({ tableName: 'Invoice' });
    assert.equal(view.result.current.loading, false);
    assert.equal(view.result.current.data[0].name, 'Invoice-1');
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('superseded cached presentations never reveal the previously selected table', async () => {
  const store = cachedViewerStore();
  const presentations = [];
  const view = renderHook(({ tableName }) => {
    const viewer = useTableViewer({ externalDbId: 'db', tableName, limit: 50 });
    presentations.push({ tableName, loading: viewer.loading, name: viewer.data[0]?.name });
    return viewer;
  }, {
    initialProps: { tableName: 'Invoice' },
    wrapper: ({ children }) => React.createElement(Provider, { store }, children),
  });
  view.rerender({ tableName: 'Customer' });
  view.rerender({ tableName: 'Invoice' });
  assert.equal(view.result.current.loading, false);
  assert.equal(view.result.current.data[0].name, 'Invoice-1');
  assert.equal(presentations.some(({ tableName, name }) => name && !name.startsWith(tableName)), false);
});

test('updating an unrelated cached table does not render the active viewer again', async () => {
  const store = cachedViewerStore();
  let renders = 0;
  const view = renderHook(() => {
    renders += 1;
    return useTableViewer({ externalDbId: 'db', tableName: 'Invoice', limit: 50 });
  }, { wrapper: ({ children }) => React.createElement(Provider, { store }, children) });
  await waitFor(() => assert.equal(view.result.current.loading, false));
  const settledRenders = renders;
  act(() => store.dispatch(tableViewerSlice.updateCachedRow({
    dbId: 'db', tableName: 'Customer', keyField: 'name', rowKey: 'Customer-1', values: { status: 'updated' },
  })));
  assert.equal(renders, settledRenders);
  assert.equal(view.result.current.data[0].name, 'Invoice-1');
});

test('loading another page after the schema cache expires keeps the active table columns', async () => {
  const store = cachedViewerStore();
  const view = renderHook(() => useTableViewer({
    externalDbId: 'db', tableName: 'Invoice', limit: 50,
  }), { wrapper: ({ children }) => React.createElement(Provider, { store }, children) });
  await waitFor(() => assert.equal(view.result.current.loading, false));
  assert.deepEqual(view.result.current.columns.map(column => column.key), ['name']);

  const request = { externalDbId: 'db', tableName: 'Invoice', page: 3, limit: 50 };
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 6 * 60 * 1000;
    act(() => {
      store.dispatch(tableViewerSlice.loadTableData.pending('page-3', request));
      store.dispatch(tableViewerSlice.loadTableData.fulfilled({
        data: [{ name: 'Invoice-3' }],
        pagination: { page: 3, limit: 50, totalItems: 101, totalPages: 3, hasNextPage: false, hasPrevPage: true },
        fromCache: false,
        cacheKey: tableViewerSlice.getTableCacheKey(request),
      }, 'page-3', request));
    });
  } finally {
    Date.now = originalNow;
  }
  assert.deepEqual(view.result.current.columns.map(column => column.key), ['name']);
});

test('pruning a full schema cache preserves the active table and its size limit', () => {
  const initial = tableViewerSlice.default(undefined, { type: 'init' });
  const schemaCache = {};
  const schemaFetchedAt = {};
  for (let index = 0; index <= 100; index += 1) {
    const key = `db:Table${index}`;
    schemaCache[key] = [{ name: 'name', type: 'string' }];
    schemaFetchedAt[key] = Date.now() - (index === 0 ? 1000 : 0);
  }
  const state = {
    ...initial, schemaCache, schemaFetchedAt, currentDbId: 'db', currentTableName: 'Table0',
  };
  const request = { externalDbId: 'db', tableName: 'Table0', page: 1, limit: 50 };
  const pending = tableViewerSlice.default(state, tableViewerSlice.loadTableData.pending('page', request));
  const result = tableViewerSlice.default(pending, tableViewerSlice.loadTableData.fulfilled({
    data: [], pagination: { page: 1, limit: 50, totalItems: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false },
    fromCache: false, cacheKey: tableViewerSlice.getTableCacheKey(request),
  }, 'page', request));
  assert.ok(result.schemaCache['db:Table0']);
  assert.equal(Object.keys(result.schemaCache).length, 100);
});


test('la información de cálculo aparece con foco sin activar el ordenamiento', async () => {
  let sorts = 0;
  const description = 'Σ(Facturas) + Σ(Recibos de Venta) - Σ(Notas de Crédito)';
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [{ key: 'amount', label: 'Monto', type: 'number', description,
        logicalExpression: 'Σ(Facturas) + Σ(Recibos) − Σ(Créditos)' }],
      enableSorting: true, onSortChange() { sorts += 1; },
    }))));
  const info = view.getByRole('button', { name: texts.calculationHelp('Monto') });
  assert.equal(info.closest('button'), info);
  assert.equal(info.parentElement.closest('button'), null);
  fireEvent.focus(info);
  await waitFor(() => {
    assert.ok(
      view
        .getByRole('tooltip')
        .textContent.includes('Σ(Facturas) + Σ(Recibos de Venta) - Σ(Notas de Crédito)')
    );
  });

  assert.equal(view.getByRole('tooltip').querySelectorAll('p').length, 1);
  fireEvent.click(info);
  assert.equal(sorts, 0);
});

test('public price help explains the default and localizes the source custom formula', () => {
  const { quickBooksPublicPriceExpression, TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
  const descriptionFor = (description) => mapReportAliases({
    key: 'item-list', columns: [{ key: 'suggestedPrice', label: 'Precio Público', description }],
  }, undefined, TypeOfOriginEnum.quickbooks_desktop).columns[0].description;
  assert.match(descriptionFor(quickBooksPublicPriceExpression), /Primero se aplica el margen; después, el IVA/);
  assert.equal(descriptionFor('SalesPrice * 2'), 'Precio de Venta × 2');
});

test('wide tables with few columns keep Actions compact and distribute free space across data columns', () => {
  tableWidth = 1800;
  const viewWithActions = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [
        { key: 'parentAccount', label: 'Cuenta padre', type: 'string' },
        { key: 'accountNumber', label: 'Número de cuenta', type: 'string' },
        { key: 'taxCode', label: 'Código impuesto ventas', type: 'string' },
      ],
      data: [{ parentAccount: 'Impuestos por Pagar:Renta', accountNumber: '2109201', taxCode: '-' }],
      onRowDetail() {},
      fitColumnWidths: true,
    }))));
  const actionCols = widths(viewWithActions).map(parseFloat);
  assert.equal(actionCols.length, 4);
  assert.equal(actionCols[3], 96);
  assert.ok(actionCols[0] > 440);
  assert.ok(actionCols[1] > 440);
  assert.ok(actionCols[2] > 440);
  assert.equal(actionCols.reduce((sum, w) => sum + w, 0), tableWidth);

  cleanup();
  tableWidth = 1600;
  const viewWithCompactLast = render(React.createElement(DataTable, props({
    columns: [
      { key: 'customer', label: 'Cliente', type: 'string' },
      { key: 'reference', label: 'Referencia', type: 'string' },
      { key: 'createdDate', label: 'Fecha', type: 'date' },
    ],
    data: [{ customer: 'Ana', reference: 'REF-1', createdDate: '2026-06-29' }],
    fitColumnWidths: true,
  })));
  const noActionCols = widths(viewWithCompactLast).map(parseFloat);
  assert.equal(noActionCols.length, 3);
  assert.ok(noActionCols[2] <= 128);
  assert.ok(noActionCols[0] > 520);
  assert.equal(noActionCols.reduce((sum, w) => sum + w, 0), tableWidth);
});

test('compactCell applies strict 37px cell height and py-0.5 padding without inflating rows', () => {
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [
        { key: 'name', label: 'Nombre', type: 'string' },
        { key: 'role', label: 'Rol', type: 'string', compactCell: true, render: () => React.createElement('span', null, 'Empleado') },
      ],
      data: [{ name: 'Ana', role: 'Empleado' }],
    }))));
  const cells = view.container.querySelectorAll('tbody tr:first-child td');
  assert.equal(cells.length, 2);
  assert.equal(cells[1].className.includes('h-[37px]'), true);
  assert.equal(cells[1].className.includes('py-0.5'), true);
});

test('direct editable parameter cell mounts inline controls matching Valor without lazy buttons and opens Country Select in 1 interaction', (t) => {
  const rows = [
    { Id: 'r1', customer: 'Ana', note: 'Uno' },
    { Id: 'r2', customer: 'Luis', note: 'Dos' },
    { Id: 'r3', customer: 'Sofía', note: 'Tres' },
  ];
  const commits = [];
  const view = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [
        { key: 'Id', label: 'Id', type: 'string' },
        { key: 'customer', label: 'Cliente', type: 'string' },
        { key: 'note', label: 'Nota', type: 'string' },
      ],
      data: rows,
      rowKeyField: 'Id',
      editableParameter: { id: 'p1', name: 'note', parameterType: 'text' },
      onEditableValueCommit: async (rowKey, value) => commits.push([rowKey, value]),
    }))));

  const inputs = view.getAllByRole('textbox', { name: 'note' });
  assert.equal(inputs.length, 3);
  assert.equal(inputs[0].value, 'Uno');
  assert.equal(inputs[0].closest('td').className.includes('h-[37px]'), true);
  assert.equal(inputs[0].closest('td').className.includes('max-h-[37px]'), true);
  assert.equal(inputs[0].closest('td').className.includes('overflow-hidden'), true);
  assert.notEqual(document.activeElement, inputs[2]);

  fireEvent.change(inputs[1], { target: { value: 'Dos editado' } });
  fireEvent.blur(inputs[1]);
  assert.deepEqual(commits, [['r2', 'Dos editado']]);
  view.unmount();

  t.mock.method(storeHooks, 'useAppDispatch', () => () => ({}));
  t.mock.method(storeHooks, 'useAppSelector', (selector) =>
    selector({
      countries: {
        items: [
          { code: 'CR', name: 'Costa Rica' },
          { code: 'US', name: 'Estados Unidos' },
        ],
        loading: false,
        loaded: true,
        error: null,
      },
    })
  );
  const countryView = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [{ key: CUSTOMER_COUNTRY_PARAM, label: 'País', type: 'category' }],
      data: [{ Id: 'c1', [CUSTOMER_COUNTRY_PARAM]: '' }],
      rowKeyField: 'Id',
      editableParameter: { id: 'p-country', name: CUSTOMER_COUNTRY_PARAM, parameterType: 'category' },
      onEditableValueCommit: async () => {},
    }))));

  const rowCombobox = countryView.getByRole('combobox', { name: CUSTOMER_COUNTRY_PARAM });
  fireEvent.keyDown(rowCombobox, { key: 'ArrowDown' });
  assert.ok(countryView.getByRole('option', { name: 'Costa Rica' }));
  assert.ok(countryView.getByRole('option', { name: 'Estados Unidos' }));
});

test('compact CountryCategorySelect renders single-line h-7 skeleton without message paragraphs while loading', t => {
  t.mock.method(storeHooks, 'useAppDispatch', () => () => ({}));
  t.mock.method(storeHooks, 'useAppSelector', (selector) =>
    selector({
      countries: { items: [], loading: true, loaded: false, error: null },
    })
  );
  const view = render(React.createElement(ParamValueEditor, {
    vp: {
      id: 'vp-country',
      externalDbId: 'db1',
      tableName: 'Customer',
      name: CUSTOMER_COUNTRY_PARAM,
      parameterType: 'category',
      categories: ['CR'],
      populationMethod: 'manual',
      syncMethod: 'empty',
      status: 'active',
    },
    externalDbId: 'db1',
    tableName: 'Customer',
    value: '',
    compact: true,
    onChange: () => {},
  }));

  const skeleton = view.container.querySelector('[data-slot="skeleton"]');
  assert.ok(skeleton);
  assert.equal(skeleton.className.includes('h-7'), true);
  assert.equal(view.container.querySelectorAll('p').length, 0);
});

test('text EditableParameterCell commits immediately without requiring blur and useTableViewer refetches updated required counts on invalidateTableData', async t => {
  const { invalidateTableData } = tableViewerSlice;
  const tableDataApi = require('../src/api/tableDataService');
  const { ColumnPopulationModal } = require('../src/components/tableViewer/ColumnPopulationModal');

  // 1. Live text commit on change (no blur required) without duplicate commit on blur
  const liveCommits = [];
  const textView = render(React.createElement(TooltipProvider, { delayDuration: 0 },
    React.createElement(DataTable, props({
      columns: [
        { key: 'Id', label: 'Id', type: 'string' },
        { key: 'personalId', label: 'Id personal', type: 'text' },
      ],
      data: [{ Id: 'c1', personalId: '' }],
      rowKeyField: 'Id',
      editableParameter: { id: 'p-pid', name: 'personalId', parameterType: 'text' },
      onEditableValueCommit: async (rowKey, value) => liveCommits.push([rowKey, value]),
    }))));
  const pidInput = textView.getByRole('textbox', { name: 'personalId' });
  fireEvent.focus(pidInput);
  fireEvent.change(pidInput, { target: { value: '3101' } });
  assert.deepEqual(liveCommits, [['c1', '3101']]);
  fireEvent.blur(pidInput);
  assert.deepEqual(liveCommits, [['c1', '3101']]);
  textView.unmount();

  // 2. ColumnPopulationModal saves text draft without blur & invalidates mounted main viewer counts
  let currentPid = '';
  const batchCalls = [];
  t.mock.method(tableDataApi, 'fetchTableSchema', async () => ({
    name: 'Customer',
    params: [{ name: 'Id', type: 'string', isKey: true }, { name: 'Name', type: 'string' }],
  }));
  t.mock.method(tableDataApi, 'fetchTableData', async () => ({
    data: [{
      Id: 'c1',
      Name: 'Cliente 1',
      personalId: currentPid,
      missingRequiredParameters: currentPid ? [] : ['personalId'],
    }],
    pagination: { page: 1, limit: 30, totalItems: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    requiredParameterStatus: {
      requiredParameterNames: ['personalId'],
      incompleteRowCount: currentPid ? 0 : 1,
      missingRequiredParameterCounts: { personalId: currentPid ? 0 : 1 },
    },
  }));
  t.mock.method(tableDataApi, 'updateDataViewerParameterBatch', async (_db, _table, _pid, recordIds, value, opts) => {
    batchCalls.push({ recordIds, value, opts });
    if (opts && opts.recordValues && opts.recordValues.c1) {
      currentPid = opts.recordValues.c1;
    }
    return { status: 'updated', updatedCount: 1 };
  });

  const testStore = configureStore({
    reducer: {
      auth: (state = { session: { user: { id: 'u1', permissions: {} }, expiresAt: '' }, selectedCompanyId: 'co1', companiesById: {} }) => state,
      authz: (state = { revisionsByOrg: {}, activeOrgId: null, lastInvalidatedAt: null }) => state,
      dataSources: dataSourceSlice.default,
      tableViewer: tableViewerSlice.default,
      countries: (state = { items: [], loading: false, loaded: true, error: null }) => state,
      geo: (state = { provincias: [], cantonsByProvincia: {}, distritosByCanton: {}, distritoAncestry: {}, loadingAncestryFor: {}, loadingProvincias: false, loadingCantones: false, loadingDistritos: false }) => state,
      parameter: (state = { byDbTable: {} }) => state,
    },
  });

  let latestMainStatus = null;
  function MainProbe() {
    const res = useTableViewer({ externalDbId: 'db1', tableName: 'Customer', limit: 30 });
    latestMainStatus = res.requiredParameterStatus;
    return null;
  }

  let closed = false;
  const parameters = [{
    id: 'p-pid', externalDbId: 'db1', tableName: 'Customer', name: 'personalId',
    label: 'Id personal', parameterType: 'text', populationMethod: 'excel',
  }];
  const modalView = render(React.createElement(Provider, { store: testStore },
    React.createElement(TooltipProvider, { delayDuration: 0 },
      React.createElement(MainProbe),
      React.createElement(ColumnPopulationModal, {
        open: true,
        onOpenChange: next => { if (!next) closed = true; },
        externalDbId: 'db1',
        sourceKey: 'quickbooks_desktop',
        tableName: 'Customer',
        parameters,
        visibleColumns: [{ key: 'Id', label: 'Id', type: 'string' }, { key: 'Name', label: 'Nombre', type: 'string' }],
        paramsLoading: false,
        dataSourceName: 'QB',
        tableDisplayName: 'Cliente',
        initialMissingRequiredParameter: 'personalId',
        initialParameterId: 'p-pid',
        requiredParameterStatus: {
          requiredParameterNames: ['personalId'],
          incompleteRowCount: 1,
          missingRequiredParameterCounts: { personalId: 1 },
        },
      })
    )
  ));

  await waitFor(() => {
    assert.equal(latestMainStatus?.incompleteRowCount, 1);
    assert.ok(document.body.querySelector('table tbody input[type="text"]'));
  });

  const modalCellInput = document.body.querySelector('table tbody input[type="text"]');
  fireEvent.focus(modalCellInput);
  fireEvent.change(modalCellInput, { target: { value: '3101123' } });

  const saveBtn = Array.from(document.body.querySelectorAll('button')).find(b => b.textContent?.includes('Guardar'));
  assert.ok(saveBtn);
  assert.equal(saveBtn.disabled, false);

  await act(async () => {
    fireEvent.click(saveBtn);
  });

  await waitFor(() => {
    assert.equal(closed, true);
    assert.equal(latestMainStatus?.incompleteRowCount, 0);
    assert.equal(latestMainStatus?.missingRequiredParameterCounts?.personalId, 0);
  });
  assert.equal(batchCalls.length, 1);
  assert.deepEqual(batchCalls[0].opts.recordValues, { c1: '3101123' });

  // Direct invalidateTableData dispatch also bumps epoch cleanly
  await act(async () => {
    testStore.dispatch(invalidateTableData({ dbId: 'db1', tableName: 'Customer' }));
  });
  modalView.unmount();
});
