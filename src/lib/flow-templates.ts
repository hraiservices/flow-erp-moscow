/** Starter flows offered by the first-run setup wizard. The owner can edit everything afterwards. */
import { NO_AUTOMATIONS, type StageAutomations } from "@/lib/flow-automations";

export interface StageDraft {
  /** Existing stage id when editing; absent for a new stage. */
  id?: string;
  name: string;
  color: string;
  isFinal: boolean;
  isPaid: boolean;
  countsAsLate: boolean;
  automations: StageAutomations;
}

export interface FlowTemplate {
  id: string;
  name: string;
  /** Left-menu group in the setup screen. */
  category: string;
  /** Extra words the setup search matches (besides the name, description and stages). */
  keywords: string;
  description: string;
  flowName: string;
  stages: StageDraft[];
}

export const STAGE_COLORS = ["#6366f1", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308", "#f97316", "#ef4444", "#a855f7", "#64748b"] as const;

function stages(...rows: [name: string, flags?: Partial<Pick<StageDraft, "isFinal" | "isPaid" | "countsAsLate">>][]): StageDraft[] {
  return rows.map(([name, flags], i) => ({
    name,
    color: STAGE_COLORS[i % STAGE_COLORS.length],
    isFinal: false,
    isPaid: false,
    countsAsLate: true,
    automations: NO_AUTOMATIONS,
    ...flags,
  }));
}

/** Stages from `finalFrom` onward are final (work finished); when `paid` the last one is the "payment complete" stage. */
function flow(names: string[], finalFrom: number, paid = true): StageDraft[] {
  return stages(
    ...names.map((n, i): [string, Partial<Pick<StageDraft, "isFinal" | "isPaid" | "countsAsLate">>?] => {
      if (i === names.length - 1 && paid) return [n, { isFinal: true, isPaid: true, countsAsLate: false }];
      if (i >= finalFrom) return [n, { isFinal: true }];
      return [n];
    })
  );
}

function tpl(id: string, category: string, name: string, description: string, flowName: string, keywords: string, names: string[], finalFrom: number, paid = true): FlowTemplate {
  return { id, category, name, description, flowName, keywords, stages: flow(names, finalFrom, paid) };
}

export const CATEGORY_ORDER = ["Sales & Retail", "Food", "Services", "Field work", "Health & Beauty", "Education", "Property", "Fashion / Tailoring", "Manufacturing", "Other"] as const;

export const FLOW_TEMPLATES: FlowTemplate[] = [
  // Sales & Retail
  tpl("retail", "Sales & Retail", "Retail / Sales order", "Take an order, prepare it, hand it over and get paid.", "Sales Orders", "shop store customer order", ["New", "Confirmed", "Packed", "Shipped", "Delivered", "Paid"], 4),
  tpl("wholesale", "Sales & Retail", "Wholesale / B2B order", "Enquiry to purchase order, dispatch, invoice and payment.", "Wholesale Orders", "b2b distributor supplier bulk purchase order", ["Enquiry", "Quote sent", "PO received", "Packed", "Dispatched", "Invoiced", "Paid"], 5),
  tpl("ecommerce", "Sales & Retail", "E-commerce fulfilment", "Online orders from payment to delivery and returns.", "Online Orders", "online shop marketplace shipping returns", ["New", "Paid", "Picking", "Shipped", "Delivered", "Returned"], 4, false),
  tpl("subscription", "Sales & Retail", "Subscription / recurring", "Trial, active plan, renewal and cancellation.", "Subscriptions", "saas membership plan renewal recurring", ["Trial", "Active", "Renewal due", "Renewed", "Cancelled"], 3, false),
  // Food
  tpl("restaurant", "Food", "Restaurant / Food", "From order to table or doorstep.", "Food Orders", "cafe kitchen takeaway delivery dining", ["Ordered", "Preparing", "Ready", "Served", "Paid"], 3),
  tpl("catering", "Food", "Catering / Events", "Enquiry, menu, confirmation, preparation and delivery.", "Catering Orders", "events wedding party menu banquet", ["Enquiry", "Menu quoted", "Confirmed", "Preparing", "Delivered", "Paid"], 4),
  tpl("bakery", "Food", "Bakery / Custom cakes", "Custom cake orders from design to collection.", "Bakery Orders", "cake pastry bake dessert", ["Ordered", "Design approved", "Baking", "Decorating", "Ready", "Collected"], 5, false),
  // Services
  tpl("services", "Services", "Services / Projects", "Enquiry through quote, work and invoice.", "Service Jobs", "freelance work jobs projects", ["Enquiry", "Quoted", "Approved", "In progress", "Completed", "Invoiced & paid"], 4),
  tpl("agency", "Services", "Agency / Design / Marketing", "Brief, proposal, design, client review and delivery.", "Client Projects", "creative studio advertising branding website", ["Brief", "Proposal", "In design", "Client review", "Revisions", "Delivered", "Paid"], 5),
  tpl("consulting", "Services", "Consulting / Freelance", "Lead, proposal, kickoff, delivery and payment.", "Engagements", "consultant coach advisor freelancer", ["Lead", "Proposal", "Kickoff", "Delivering", "Invoiced", "Paid"], 4),
  tpl("software", "Services", "IT / Software projects", "Backlog to release.", "Software Projects", "development app website developer it tech", ["Backlog", "Planned", "In development", "Testing", "Released"], 4, false),
  tpl("legal", "Services", "Legal / Accounting cases", "Intake, documents, work, filing and closing.", "Cases", "lawyer law accountant tax audit compliance", ["Intake", "Documents collected", "In progress", "Filed", "Closed"], 4, false),
  tpl("recruitment", "Services", "Recruitment", "Opening to sourcing, interviews, offer and joining.", "Hiring", "hr staffing jobs candidates hiring", ["Opening", "Sourcing", "Interview", "Offer", "Joined"], 4, false),
  tpl("support", "Services", "Support tickets", "Triage and resolve customer issues.", "Tickets", "helpdesk customer support complaints issues", ["New", "Triaged", "In progress", "Resolved", "Closed"], 3, false),
  tpl("photography", "Services", "Photography / Video", "Booking, shoot, editing and delivery.", "Shoots", "photographer videographer wedding shoot editing", ["Booked", "Shoot done", "Editing", "Client review", "Delivered", "Paid"], 4),
  // Field work
  tpl("construction", "Field work", "Construction / Interiors / Renovation", "Enquiry, site visit, quote, work and handover.", "Site Projects", "builder contractor interior renovation carpenter painter", ["Enquiry", "Site visit", "Quote", "Approved", "In progress", "Handover", "Paid"], 5),
  tpl("installation", "Field work", "Installation / AMC", "Booked, scheduled, on site and invoiced.", "Installations", "technician ac appliance service contract amc", ["Booked", "Scheduled", "On site", "Completed", "Invoiced"], 3, false),
  tpl("repair", "Field work", "Repair / Maintenance", "Receive an item, diagnose, fix and return it.", "Repair Jobs", "fix electronics mobile service workshop", ["Received", "Diagnosis", "Awaiting approval", "Repairing", "Ready for pickup", "Returned", "Paid"], 5),
  tpl("cleaning", "Field work", "Cleaning / Home services", "Booked, assigned, done and paid.", "Service Bookings", "cleaning plumber electrician maid pest home", ["Booked", "Assigned", "In service", "Done", "Paid"], 3),
  tpl("logistics", "Field work", "Logistics / Delivery", "Booking, pickup, transit and proof of delivery.", "Shipments", "courier transport cargo freight delivery", ["Booked", "Picked up", "In transit", "Delivered", "POD received"], 3, false),
  tpl("garage", "Field work", "Vehicle service / Garage", "Inspection, approval, repair and handover.", "Vehicle Jobs", "car bike auto mechanic workshop garage", ["Received", "Inspection", "Customer approval", "Repairing", "Ready", "Delivered", "Paid"], 5),
  // Health & Beauty
  tpl("salon", "Health & Beauty", "Salon / Spa / Clinic", "Appointment to service and payment.", "Appointments", "hair beauty spa clinic doctor dentist appointment", ["Booked", "Arrived", "In service", "Done", "Paid"], 3),
  tpl("fitness", "Health & Beauty", "Gym / Coaching", "Enquiry, trial, membership and renewal.", "Members", "gym yoga fitness trainer membership", ["Enquiry", "Trial", "Joined", "Active", "Renewal due"], 3, false),
  // Education
  tpl("education", "Education", "Courses / Admissions", "Enquiry, counselling, enrolment and completion.", "Admissions", "school coaching institute training students course", ["Enquiry", "Counselling", "Enrolled", "Studying", "Completed"], 4, false),
  // Property
  tpl("realestate", "Property", "Real estate / Lettings", "Enquiry, viewing, offer and closing.", "Property Deals", "broker agent rent sale flat house plot", ["Enquiry", "Viewing", "Offer", "Documentation", "Closed"], 4, false),
  // Fashion / Tailoring
  tpl("tailoring", "Fashion / Tailoring", "Fashion / Tailoring", "Custom garments from order to delivery.", "Tailoring Orders", "tailor stitching boutique garments clothes dress suit", ["Received", "Cutting", "Stitching", "Finishing", "Ready", "Delivered", "Paid"], 5),
  tpl("boutique", "Fashion / Tailoring", "Boutique / Ready-made retail", "Ready-to-wear sales from order to payment.", "Boutique Orders", "clothing shop fashion store apparel", ["New", "Confirmed", "Packed", "Dispatched", "Delivered", "Paid"], 4),
  tpl("alterations", "Fashion / Tailoring", "Alterations & repairs", "Receive, measure, alter and return.", "Alterations", "alter fitting hemming mending tailor", ["Received", "Measured", "Altering", "Ready", "Delivered", "Paid"], 4),
  tpl("bridal", "Fashion / Tailoring", "Bridal / Occasion wear", "Design, advance, production, fittings and delivery.", "Bridal Orders", "wedding lehenga gown couture occasion", ["Enquiry", "Design finalised", "Advance paid", "Production", "Fittings", "Ready", "Delivered", "Paid"], 6),
  tpl("garment-mfg", "Fashion / Tailoring", "Garment manufacturing (bulk)", "Bulk garment production from fabric to dispatch.", "Garment Orders", "factory export apparel production bulk", ["Planned", "Fabric ready", "Cutting", "Stitching", "Quality check", "Packed", "Dispatched"], 6, false),
  // Manufacturing
  tpl("manufacturing", "Manufacturing", "Manufacturing / Production", "Plan, produce, check quality and dispatch.", "Production Orders", "factory make product assembly production", ["Planned", "Materials ready", "In production", "Quality check", "Dispatched", "Paid"], 4),
  // Other
  tpl("travel", "Other", "Travel & Events", "Enquiry, itinerary, booking and trip completion.", "Trips", "tour travel agency trip booking event", ["Enquiry", "Itinerary sent", "Booked", "Travelling", "Completed"], 4, false),
  tpl("printing", "Other", "Print / Sign shop", "Enquiry, proof, approval, printing and delivery.", "Print Jobs", "printing flex banner signage press design", ["Enquiry", "Proof sent", "Approved", "Printing", "Ready", "Delivered", "Paid"], 5),
  tpl("project", "Other", "Generic project / Tasks", "A simple board for any kind of work.", "Projects", "task todo kanban general work", ["To do", "In progress", "Review", "Done"], 3, false),
  { id: "blank", category: "Other", name: "Blank — build my own", keywords: "custom empty scratch own", description: "Start with a minimal flow and define every stage yourself.", flowName: "My Flow", stages: stages(["To do"], ["In progress"], ["Done", { isFinal: true }]) },
];

export function templateById(id: string): FlowTemplate {
  return FLOW_TEMPLATES.find((t) => t.id === id) ?? FLOW_TEMPLATES[FLOW_TEMPLATES.length - 1];
}
