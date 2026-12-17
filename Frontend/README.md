# iPayroll Application

This is a payroll application built on the HRMS Frontend's architecture. The folder layout, tech stack, sign-in page, shell (sidebar, top bar, page header band) and UI kit are the same as `../Frontend`. The payroll screens, rules and calculations come from `iPayroll System Wireframe.html`, rewritten as React pages and plain JS modules. The HTML file is not embedded.

## Run

```bash
npm install      # node_modules is currently a link to ../Frontend/node_modules; delete the link first for a separate install
npm run dev      # dev server
npm run build    # production build
npm test         # engine tests: seed, tax, salary, workflow, cycle (node --test)
```

### Signing in

Sign in with a demo account from the login screen. The password for every account is `demo@123`; the approver's OTP is `123456`.

| Demo user | Role | Login sites |
|---|---|---|
| r.verma | Initiator (maker) | all |
| m.nair | Reviewer | all |
| v.sethi | Approver (needs an OTP) | All units, HQ New Delhi |
| d.rawat | Unit HR | RO Lucknow only |
| 300310 | Employee (self service) | HQ New Delhi |

The login site sets the **Unit** in the top bar. To switch persona without signing out, open the user menu and use **Acting as**. Data is stored in localStorage under `ipayroll-app`; **Reset demo data** in the user menu restores the seed.

## What is in it

| Menu | Screens |
|---|---|
| Start | Home tiles, manager dashboard (to-do list, reminders, net pay by office, cycle status) |
| Masters | Payroll type, salary type, pay code (custom earning/deduction form), salary structure, cost center, advance master |
| Income tax masters | Combined slab master with a tax calculator, financial year, IT slab, professional tax, sections, Chapter VI A, section 10, section 24, HRA |
| Monthly payroll run | Unit-wise payroll cycles: 19 steps in 8 phases, from attendance to payslips |
| Transactions | Salary type and cost center mapping, adhoc, arrears, advance request and foreclosure, readiness, stop payment, absenteeism, IT declaration approval, processing, reconcile, authorization |
| Other payments | Advances and leave encashment, with bank statement and invoice reports |
| Reports | Reports hub (34 reports, including Form 16 A/B, 12BA, 12BB, 16A, 24Q, ECR, Form 3A), salary slip |
| Employee self service | Employee dashboard, my IT declaration |

Every master and request goes **Initiator → Reviewer → Approver** (statuses Draft, Pending Review, Pending Approval, Reverted, Rejected, Approved). Each record keeps its full history.

## Folder structure (same as Frontend)

```
src/
  app/
    router.jsx                 every screen is /:key; views inside a screen use query params (?new=1, ?edit=ID, ?id=…)
    routeComponents.js         screen registry: specs.json → page components
    components/AppLayout.jsx   shell: sidebar, top bar (unit selector, notifications, acting-as), header band, rules panel
    components/ProtectedRoutes.jsx  login gate + idle sign-out
    providers/StoreProvider.jsx     global store (useApp → db, mutate, notify, show, confirm)
  data/
    constants.js               offices, grades, personas, organisation details
    seed.js                    demo data (16 employees, Apr–Nov 2026 authorised payroll, cycles, requests)
    specs.json                 menu groups and per-screen business rules
  modules/<Module>/pages/      Start, Masters, IncomeTax, Employee, MonthlyPayroll, OtherPayments, Loans, Reports, EmployeeSelfService
  services/api/                axios client for a future backend
  shared/
    components/ui/             ui.jsx (HRMS UI kit), Workflow.jsx, WfForm.jsx, Payslip.jsx, BankReport.jsx
    store/state.js             shared data binding S (bound by StoreProvider)
    store/workflow.js          CFG for the 18 workflow modules, inbox and pending lists, submit/act actions
    store/payrun.js            monthly cycle: phases, steps, checks, actions
    store/runReport.jsx        report registry
    utils/engine.js            payroll engine: salary, TDS (slabs, 87A rebate, cess), PT, LWP, arrears, advances
    utils/format.js            dates, money, financial-year helpers
    styles/                    payroll.css + hrms/* (from Frontend), ipayroll.css, cycle.css, reports.css, transactions.css
    theme/                     HRMS theme tokens (blue / green palettes)
```

State changes always go through `mutate(() => …)`. Engine and workflow functions read and write `S`, which StoreProvider binds to the working copy while the change runs.

## Differences from the Frontend app

- The CPF, Pension, Labour and Administration modules were removed because the payroll wireframe does not include them. Business rules (sign-in lockout, idle timeout) still come from `shared/utils/params.js`.
- The top bar has a **Unit** selector in place of the pay-period selector. Payroll months are chosen on each screen, as in the wireframe.
