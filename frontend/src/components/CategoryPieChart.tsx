import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { TooltipProps } from "recharts";
import type { Transaction } from "../types";

interface CategoryPieChartProps {
  /** Rows after all filters; only these are drawn. */
  transactions: Transaction[];
  /** Rows before the category/subcategory filters; used so the legend can list (and re-add) hidden categories. */
  allTransactions?: Transaction[];
  onCategoryClick?: (category: string) => void;
}

interface SubcategoryRow {
  name: string;
  value: number;
}

interface ChartRow {
  name: string;
  value: number;
  subcategories: SubcategoryRow[];
}

const NO_SUBCATEGORY = "No subcategory";

const COLORS = ["#6366f1", "#38bdf8", "#2dd4bf", "#a3e635", "#fbbf24", "#fb923c", "#f472b6", "#a78bfa", "#94a3b8"];

const round2 = (value: number) => Math.round(value * 100) / 100;

function groupByCategory(transactions: Transaction[]): ChartRow[] {
  const grouped = new Map<string, number>();
  const groupedSub = new Map<string, Map<string, number>>();

  for (const transaction of transactions) {
    if (transaction.category.trim().toLowerCase() === "income") {
      continue;
    }

    const numericAmount = Number.parseFloat(transaction.amount);
    if (Number.isNaN(numericAmount)) {
      continue;
    }

    // Use absolute amount so both income and expenses are visible in the pie chart.
    const normalized = Math.abs(numericAmount);
    grouped.set(transaction.category, (grouped.get(transaction.category) ?? 0) + normalized);

    const subName = transaction.subCategory?.trim() || NO_SUBCATEGORY;
    const subs = groupedSub.get(transaction.category) ?? new Map<string, number>();
    subs.set(subName, (subs.get(subName) ?? 0) + normalized);
    groupedSub.set(transaction.category, subs);
  }

  return Array.from(grouped.entries())
    .map(([name, value]) => ({
      name,
      value: round2(value),
      subcategories: Array.from(groupedSub.get(name) ?? [])
        .map(([subName, subValue]) => ({ name: subName, value: round2(subValue) }))
        .sort((a, b) => b.value - a.value)
    }))
    .sort((a, b) => b.value - a.value);
}

function CategoryTooltip({ active, payload }: TooltipProps<number, string>) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) {
    return null;
  }

  // A category with only "no subcategory" spending has nothing to break down.
  const showBreakdown = !(row.subcategories.length === 1 && row.subcategories[0].name === NO_SUBCATEGORY);

  return (
    <div className="pie-tooltip">
      <div className="pie-tooltip-header">
        <span>{row.name}</span>
        <span>{row.value.toFixed(2)}</span>
      </div>
      {showBreakdown && (
        <ul className="pie-tooltip-list">
          {row.subcategories.map((sub) => (
            <li key={sub.name} className={sub.name === NO_SUBCATEGORY ? "pie-tooltip-muted" : undefined}>
              <span>{sub.name}</span>
              <span>
                {sub.value.toFixed(2)}
                <span className="pie-tooltip-share">{row.value > 0 ? Math.round((sub.value / row.value) * 100) : 0}%</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CategoryPieChart({ transactions, allTransactions, onCategoryClick }: CategoryPieChartProps) {
  const data = useMemo(() => groupByCategory(transactions), [transactions]);
  const allData = useMemo(
    () => (allTransactions ? groupByCategory(allTransactions) : data),
    [allTransactions, data]
  );

  // Colors follow the unfiltered order, so a category keeps its color when others are hidden.
  const colorByCategory = useMemo(() => {
    const colors = new Map<string, string>();
    allData.forEach((row, index) => colors.set(row.name, COLORS[index % COLORS.length]));
    return colors;
  }, [allData]);

  // Hidden categories are missing here and keep their unfiltered total in the legend.
  const activeValues = useMemo(() => new Map(data.map((row) => [row.name, row.value])), [data]);

  return (
    <section className="card chart-card">
      <h2>Category distribution</h2>
      {onCategoryClick && data.length > 0 && <p className="chart-hint">Click a category to hide or show it</p>}
      {allData.length === 0 ? (
        <p className="empty">No data for chart.</p>
      ) : (
        <>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="66%"
                  outerRadius="92%"
                  paddingAngle={2}
                  cornerRadius={4}
                  stroke="none"
                  onClick={(entry: { name?: string }) => {
                    if (entry.name) {
                      onCategoryClick?.(entry.name);
                    }
                  }}
                  className={onCategoryClick ? "pie-clickable" : undefined}
                >
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={colorByCategory.get(entry.name)} />
                  ))}
                </Pie>
                <Tooltip content={<CategoryTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Amounts live here rather than around the ring, where they were cut off and overlapped in a narrow card. */}
          <ul className="pie-legend">
            {allData.map((row) => {
              const activeValue = activeValues.get(row.name);
              const isActive = activeValue !== undefined;
              const content = (
                <>
                  <span
                    className="pie-legend-dot"
                    style={{ background: isActive ? colorByCategory.get(row.name) : "#9a9aa3" }}
                  />
                  <span className={isActive ? "pie-legend-name" : "pie-legend-name legend-inactive"} title={row.name}>
                    {row.name}
                  </span>
                  <span className={isActive ? "pie-legend-value" : "pie-legend-value legend-inactive"}>
                    {(activeValue ?? row.value).toFixed(2)}
                  </span>
                </>
              );
              return (
                <li key={row.name}>
                  {onCategoryClick ? (
                    <button
                      type="button"
                      className="pie-legend-item"
                      aria-pressed={isActive}
                      onClick={() => onCategoryClick(row.name)}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="pie-legend-item">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

