// Screen registry: joins the screen specs (specs.json) to their React components.
import specs from '../data/specs.json';
import * as start from '../modules/Start/pages/Start.jsx';
import * as masters from '../modules/Masters/pages/Masters.jsx';
import { TaxSlabMaster } from '../modules/Masters/pages/TaxMaster.jsx';
import * as employee from '../modules/Employee/pages/Employee.jsx';
import * as payroll from '../modules/MonthlyPayroll/pages/MonthlyPayroll.jsx';
import { Cycles } from '../modules/MonthlyPayroll/pages/PayrollCycle.jsx';
import * as other from '../modules/OtherPayments/pages/OtherPayments.jsx';
import * as loans from '../modules/Loans/pages/Loans.jsx';
import * as tax from '../modules/IncomeTax/pages/IncomeTax.jsx';
import * as reports from '../modules/Reports/pages/Reports.jsx';
import * as ess from '../modules/EmployeeSelfService/pages/EmployeeSelfService.jsx';

const COMPONENTS = {
  login: start.Login, dash: start.Dashboard, mss: start.ManagerDashboard,
  's-home': ess.Home, myItd: ess.MyDeclaration,
  'm-payrollType': masters.PayrollTypes, 'm-salaryType': masters.SalaryTypes, 'm-paycode': masters.PayCodes, 'm-salaryStructure': masters.Structures, 'm-costCenter': masters.CostCentres, 'm-advMaster': masters.AdvanceMaster,
  itm: TaxSlabMaster, 'm-finYear': tax.FinYears, 'm-itSlab': tax.TaxSlabs, 'm-profTax': tax.ProfTax, 'm-itSection': tax.Sections, 'm-chapVIA': tax.ChapterVIA, 'm-sec10': tax.Section10, 'm-sec24': tax.Section24, 'm-itHRA': tax.TaxHra,
  cycles: Cycles,
  empSal: employee.SalaryTypeMap, empCC: employee.CostCenterMap,
  'm-adhoc': payroll.Adhoc, 'm-arrears': payroll.Arrears, 'm-advReq': loans.AdvanceRequest, 'm-foreclose': loans.Foreclosure,
  readiness: payroll.Readiness, stopPay: payroll.StopPayment, absent: payroll.Absenteeism, itd: tax.DeclarationApproval,
  payProc: payroll.Processing, reconcile: payroll.Reconcile, payAuth: payroll.Authorization,
  opAdv: other.Advances, opEnc: other.LeaveEncashment,
  rpts: reports.ReportsHub, slip: reports.SalarySlip,
};

export const GROUPS = specs.groups;
export const SCREENS = specs.screens.map((s) => ({ ...s, Comp: COMPONENTS[s.key] }));
// Screens an employee (self service) may open.
export const ESS_SCREENS = ['s-home', 'myItd', 'm-advReq', 'm-foreclose', 'slip', 'rpts'];
