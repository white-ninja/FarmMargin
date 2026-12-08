# FarmMargin

FarmMargin is a responsive farm cost and profitability planner built with HTML, CSS, and vanilla JavaScript. It records farm expenses, production, and sales in browser local storage, calculates profitability, exports CSV records, and includes Frankfurter and World Bank API insights.

## Features

- Farm profile management
- Expense, production, and sales records
- Editing and deletion
- Expense category breakdown
- Revenue, profit, profit margin, ROI, and cost-per-unit calculations
- Currency reference conversion through the Frankfurter API
- Nigeria agricultural indicators through the World Bank API
- CSV export
- Responsive and keyboard-accessible interface

## Run locally

Serve the project from its root directory:

```powershell
py -m http.server 8000
```

Then open `http://localhost:8000`.

## Deployment

The project can be deployed with GitHub Pages. Push the repository to GitHub, open the repository **Settings > Pages**, and select the `main` branch with the root directory.