export function sumAmount(records) {
  return records.reduce((total, record) => total + Number(record.amount || 0), 0);
}

export function getExpensesByCategory(expenses) {
  return expenses.reduce((totals, expense) => {
    totals[expense.category] = (totals[expense.category] || 0) + Number(expense.amount);
    return totals;
  }, {});
}

export function getProductionQuantity(production) {
  return production.reduce((total, record) => total + Number(record.quantity || 0), 0);
}

export function getSalesRevenue(sales) {
  return sales.reduce((total, sale) => total + Number(sale.quantity) * Number(sale.unitPrice), 0);
}

export function getMetrics(expenses, production, sales) {
  const expensesTotal = sumAmount(expenses);
  const revenue = getSalesRevenue(sales);
  const profit = revenue - expensesTotal;
  const quantity = getProductionQuantity(production);
  // Margin uses revenue as its base; ROI uses the invested expense total.
  return {
    expenses: expensesTotal,
    revenue,
    profit,
    margin: revenue ? (profit / revenue) * 100 : 0,
    roi: expensesTotal ? (profit / expensesTotal) * 100 : 0,
    costPerUnit: quantity ? expensesTotal / quantity : null,
    quantity,
  };
}
