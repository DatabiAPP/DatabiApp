import { sumReportHomeCurrencyRows, type CustomerFamilyNode, type ReportHomeCurrencyRow } from '@ikxvxn/databi-sharedtypes';

type Row = Record<string, unknown> & ReportHomeCurrencyRow;

export const CUSTOMER_TREE_COLUMN_KEY = 'customerTreeNode';

function getCustomerPath(row: Row) {
  return row.customerFamilyPath as CustomerFamilyNode[] | undefined;
}

export function getCustomerTreeMaxDepth(rows: Row[]) {
  return rows.reduce((max, row) => Math.max(max, (getCustomerPath(row)?.length ?? 1) - 1), 0);
}

export interface CustomerTreeNode {
  key: string;
  name?: string;
  currency?: string;
  rows: Row[];
  children: Map<string, CustomerTreeNode>;
  salesRows: Row[];
}

export function buildCustomerTree(rows: Row[], sales: boolean) {
  const roots = new Map<string, CustomerTreeNode>();
  let maxDepth = 0;
  rows.forEach((row, index) => {
    const path = getCustomerPath(row);
    if (!path?.length) {
      const key = `row:${index}`;
      roots.set(key, { key, rows: [row], children: new Map(), salesRows: [] });
      return;
    }

    maxDepth = Math.max(maxDepth, path.length - 1);
    const currency = sales && typeof row.currency === 'string' ? row.currency : undefined;
    let siblings = roots;
    path.forEach(({ key: identity, name }, depth) => {
      const key = JSON.stringify([identity, currency]);
      let node = siblings.get(key);
      if (!node) {
        node = { key, name, currency, rows: [], children: new Map(), salesRows: [] };
        siblings.set(key, node);
      }
      if (sales) node.salesRows.push(row);
      if (depth === path.length - 1) node.rows.push(row);
      siblings = node.children;
    });
  });
  return {
    roots: [...roots.values()].sort((a, b) => Number(b.children.size > 0) - Number(a.children.size > 0)),
    maxDepth,
  };
}

function sumSales(node: CustomerTreeNode): Row {
  const rows = node.salesRows;
  const currency = node.currency;
  const sum = currency && rows.every(row => typeof row.netSales === 'number' && Number.isFinite(row.netSales))
    ? sumReportHomeCurrencyRows(rows.map(row => ({
        _homeCurrency: { currency, values: { netSales: String(row.netSales) } },
      })))
    : undefined;
  const amount = sum?.values.netSales;
  return {
    currency,
    netSales: amount == null ? null : Number(amount),
    _homeCurrency: rows.every(row => row._homeCurrency) ? sumReportHomeCurrencyRows(rows) : undefined,
  };
}

function getNodeRow(node: CustomerTreeNode, familyTotal: boolean): Row {
  if (familyTotal) return { ...node.rows[0], ...sumSales(node) };
  return node.rows.length === 1 ? node.rows[0] : {};
}

export function sortCustomerTree(
  siblings: CustomerTreeNode[],
  sales: boolean,
  compare: (left: Row, right: Row) => number,
): CustomerTreeNode[] {
  return siblings
    .map(node => {
      const row = getNodeRow(node, sales && node.children.size > 0);
      return { node, row: { ...row, [CUSTOMER_TREE_COLUMN_KEY]: node.name ?? row.customerHierarchy } };
    })
    .sort((left, right) => compare(left.row, right.row))
    .map(({ node }) => ({
      ...node,
      rows: node.rows.length > 1 && !(sales && node.children.size > 0)
        ? [...node.rows].sort(compare)
        : node.rows,
      children: new Map(
        sortCustomerTree([...node.children.values()], sales, compare).map(child => [child.key, child])
      ),
    }));
}

export interface VisibleCustomerNode {
  row: Row;
  depth: number;
  key: string;
  name?: string;
  expandable?: boolean;
  expanded?: boolean;
  heading?: boolean;
  familyTotal?: boolean;
}

export function flattenCustomerTree(
  roots: CustomerTreeNode[],
  maxDepth: number,
  expanded: ReadonlySet<string>,
  sales: boolean,
) {
  const result: VisibleCustomerNode[] = [];
  function visit(node: CustomerTreeNode, depth: number) {
    const hasChildren = node.children.size > 0;
    const expandable = depth < maxDepth && hasChildren;
    const isExpanded = expandable && expanded.has(node.key);
    const heading = node.rows.length !== 1;
    const familyTotal = sales && hasChildren;
    result.push({
      row: getNodeRow(node, familyTotal),
      key: node.key,
      depth,
      name: node.name,
      expandable,
      expanded: isExpanded,
      heading,
      familyTotal,
    });
    if (node.rows.length > 1 && !familyTotal) {
      node.rows.forEach((row, index) => {
        result.push({ row, depth, key: JSON.stringify([node.key, index]) });
      });
    }
    if (isExpanded) node.children.forEach(child => visit(child, depth + 1));
  }
  roots.forEach(node => visit(node, 0));
  return result;
}
