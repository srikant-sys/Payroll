// Loans: advance requests and advance foreclosure, both on the maker → reviewer → approver workflow
// (shared/store/workflow.js: advReq, foreclose). Employees raise their own requests from self service.
import WorkflowScreen from '../../../shared/components/ui/Workflow.jsx';

export const AdvanceRequest = () => <WorkflowScreen k="advReq" />;
export const Foreclosure = () => <WorkflowScreen k="foreclose" />;
