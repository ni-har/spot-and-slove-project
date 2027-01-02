export const DATA_VERSION = 5;

const categorySeed = [
  { id: "roads", name: "Roads and Footpaths" },
  { id: "water", name: "Water Supply" },
  { id: "waste", name: "Waste Management" },
  { id: "lighting", name: "Street Lighting" },
  { id: "safety", name: "Public Safety" }
];

const officerSeed = [
  {
    id: "officer-1",
    displayName: "Officer One",
    email: "officer1@example.test",
    demoPassword: "OfficerDemo!123",
    assignedCategoryIds: ["roads", "water", "waste", "lighting", "safety"]
  },
  {
    id: "officer-2",
    displayName: "Officer Two",
    email: "officer2@example.test",
    demoPassword: "OfficerDemo!123",
    assignedCategoryIds: ["water", "waste"]
  },
  {
    id: "officer-3",
    displayName: "Officer Three",
    email: "officer3@example.test",
    demoPassword: null,
    assignedCategoryIds: ["lighting", "safety"]
  }
];

const complaintSeed = [
  { categoryId: "roads", title: "Pavement surface is uneven", description: "A section of the footpath needs repair near the community hall.", status: "Under review", priority: "normal", officerId: "officer-1", ageDays: 4, dueDays: 2 },
  { categoryId: "water", title: "Low water pressure on the street", description: "Several homes report reduced water pressure during the morning.", status: "Submitted", priority: "normal", officerId: null, ageDays: 1, dueDays: -1 },
  { categoryId: "waste", title: "Collection missed this week", description: "Household waste was not collected on the scheduled day.", status: "Assigned", priority: "normal", officerId: "officer-2", ageDays: 3, dueDays: 1 },
  { categoryId: "lighting", title: "Street light is not working", description: "The street light at the junction is not turning on after dusk.", status: "In progress", priority: "high", officerId: "officer-3", ageDays: 8, dueDays: 2 },
  { categoryId: "safety", title: "Loose cover near walkway", description: "A utility cover is loose beside a public walkway.", status: "Needs information", priority: "high", officerId: "officer-3", ageDays: 5, dueDays: -1 },
  { categoryId: "roads", title: "Drain cover sits below road level", description: "A drain cover appears lower than the surrounding road.", status: "Resolved", priority: "high", officerId: "officer-1", ageDays: 7, dueDays: 3 },
  { categoryId: "water", title: "Water meter access blocked", description: "A public access point is difficult to reach due to debris.", status: "Closed", priority: "low", officerId: "officer-1", ageDays: 12, dueDays: 4 },
  { categoryId: "waste", title: "Overflowing public bin", description: "A public bin near the park is full and needs collection.", status: "Rejected", priority: "low", officerId: "officer-2", ageDays: 6, dueDays: 2 },
  { categoryId: "lighting", title: "Lamp flickers intermittently", description: "A lamp on the pedestrian path flickers throughout the evening.", status: "Reopened", priority: "normal", officerId: "officer-3", ageDays: 9, dueDays: -1 },
  { categoryId: "safety", title: "Damaged railing on steps", description: "The handrail on the public steps is loose.", status: "In progress", priority: "high", officerId: "officer-3", ageDays: 2, dueDays: 1 },
  { categoryId: "roads", title: "Pothole forming by crossing", description: "A pothole is developing close to the marked crossing.", status: "Assigned", priority: "high", officerId: "officer-1", ageDays: 1, dueDays: 2 },
  { categoryId: "water", title: "Water valve area needs clearing", description: "The public valve area is obstructed and needs inspection.", status: "Under review", priority: "normal", officerId: "officer-1", ageDays: 2, dueDays: 3 },
  { categoryId: "waste", title: "Recycling point needs service", description: "The recycling point is full and needs service.", status: "Submitted", priority: "normal", officerId: null, ageDays: 1, dueDays: -1 },
  { categoryId: "lighting", title: "Dark section along public path", description: "Several lights along the public path are not operating.", status: "Closed", priority: "high", officerId: "officer-3", ageDays: 14, dueDays: 5 },
  { categoryId: "safety", title: "Missing warning sign", description: "A warning sign is missing near a public works area.", status: "Duplicate", priority: "normal", officerId: "officer-3", ageDays: 4, dueDays: 1, duplicateOfId: "complaint-005" },
  { categoryId: "roads", title: "Footpath debris after works", description: "Loose debris remains on the footpath after nearby works.", status: "Resolved", priority: "normal", officerId: "officer-1", ageDays: 1, dueDays: 2 },
  { categoryId: "water", title: "Public tap needs inspection", description: "The public tap handle is difficult to operate.", status: "In progress", priority: "low", officerId: "officer-2", ageDays: 3, dueDays: 2 },
  { categoryId: "waste", title: "Missed collection at shared point", description: "The shared collection point was skipped on the scheduled day.", status: "Needs information", priority: "normal", officerId: "officer-2", ageDays: 8, dueDays: -1 },
  { categoryId: "lighting", title: "Lamp at bus stop is out", description: "The lamp next to the public bus stop is not working.", status: "Submitted", priority: "high", officerId: null, ageDays: 1, dueDays: 1 },
  { categoryId: "safety", title: "Surface damage near steps", description: "The surface beside the public steps is damaged.", status: "Assigned", priority: "normal", officerId: "officer-3", ageDays: 1, dueDays: 2 },
  { categoryId: "roads", title: "Fallen live wire near crossing", description: "A fallen live wire is blocking the road and may cause electric shock.", status: "Submitted", priority: "high", officerId: null, ageDays: 1, dueDays: -1, emergency: true },
  { categoryId: "water", title: "Strong gas smell by pipeline", description: "Residents report a gas smell near a damaged pipeline and need urgent advice.", status: "Under review", priority: "high", officerId: "officer-1", ageDays: 2, dueDays: -1, emergency: true },
  { categoryId: "roads", title: "Flooded road after pipe failure", description: "A flooded road is blocking the route and one vehicle is injured in the water.", status: "Needs information", priority: "high", officerId: "officer-1", ageDays: 3, dueDays: -1, emergency: true }
];

const historyByStatus = {
  "Submitted": [["Submitted", null]],
  "Under review": [["Submitted", null], ["Under review", "Submitted"]],
  "Assigned": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"]],
  "In progress": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"], ["In progress", "Assigned"]],
  "Needs information": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"], ["In progress", "Assigned"], ["Needs information", "In progress"]],
  "Resolved": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"], ["In progress", "Assigned"], ["Resolved", "In progress"]],
  "Closed": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"], ["In progress", "Assigned"], ["Resolved", "In progress"], ["Closed", "Resolved"]],
  "Rejected": [["Submitted", null], ["Under review", "Submitted"], ["Rejected", "Under review"]],
  "Duplicate": [["Submitted", null], ["Under review", "Submitted"], ["Duplicate", "Under review"]],
  "Reopened": [["Submitted", null], ["Under review", "Submitted"], ["Assigned", "Under review"], ["In progress", "Assigned"], ["Resolved", "In progress"], ["Reopened", "Resolved"]]
};

function isoDaysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function createStatusEvents(complaint, complaintIndex, officerId) {
  const statuses = historyByStatus[complaint.status];
  const createdAt = isoDaysFromNow(-complaint.ageDays);

  return statuses.map(([newStatus, oldStatus], eventIndex) => {
    const timestamp = new Date(Date.parse(createdAt) + eventIndex * 60 * 60 * 1000).toISOString();
    const reason = newStatus === "Rejected"
      ? "This report does not meet the service criteria."
      : newStatus === "Duplicate"
        ? "A matching report is already being handled."
        : newStatus === "Reopened"
          ? "The reported issue needs further review."
          : null;
    const statusEvent = {
      id: `seed-event-${complaintIndex + 1}-${eventIndex + 1}`,
      complaint_id: `complaint-${String(complaintIndex + 1).padStart(3, "0")}`,
      old_status: oldStatus,
      new_status: newStatus,
      actor_id: eventIndex === 0 ? "demo-system" : officerId || "officer-1",
      public_message: reason || (newStatus === "Submitted" ? "Complaint submitted." : `Status changed to ${newStatus}.`),
      internal_note: null,
      timestamp
    };

    return {
      statusEvent,
      auditEvent: {
        id: `seed-audit-${complaintIndex + 1}-${eventIndex + 1}`,
        actor_id: statusEvent.actor_id,
        action: "status_changed",
        entity_type: "complaint",
        entity_id: statusEvent.complaint_id,
        status_event_id: statusEvent.id,
        details: { old_status: oldStatus, new_status: newStatus },
        timestamp
      }
    };
  });
}

export function createSeedData() {
  const auditEvents = [];
  const complaints = complaintSeed.map((seed, index) => {
    const id = `complaint-${String(index + 1).padStart(3, "0")}`;
    const createdAt = isoDaysFromNow(-seed.ageDays);
    const history = createStatusEvents(seed, index, seed.officerId);
    history.forEach((item) => {
      if (item.statusEvent.new_status === "Resolved") {
        item.statusEvent.sla_due_at = isoDaysFromNow(seed.dueDays);
      }
    });
    auditEvents.push(...history.map((item) => item.auditEvent));

    return {
      id,
      reference: `SS-2026-${String(index + 1).padStart(3, "0")}`,
      title: seed.title,
      description: seed.description,
      categoryId: seed.categoryId,
      location: `Civic area ${String.fromCharCode(65 + (index % 5))}`,
      status: seed.status,
      priority: seed.priority,
      assignedOfficerId: seed.officerId,
      duplicateOfId: seed.duplicateOfId || null,
      createdAt,
      updatedAt: isoDaysFromNow(0),
      dueAt: isoDaysFromNow(seed.dueDays),
      slaPausedMs: 0,
      slaPauseStartedAt: seed.status === "Needs information"
        ? history[history.length - 1].statusEvent.timestamp
        : null,
      resolutionChecklist: {
        siteVisited: false,
        workCompleted: false,
        evidenceNoted: false,
        residentInformed: false
      },
      tags: [],
      pinnedBy: [],
      visits: [],
      handoverNotes: [],
      emergencyReview: null,
      emergency: seed.emergency === true,
      emergencyReviewed: false,
      escalated: false,
      escalations: [],
      escalationEvents: [],
      workOrders: [],
      status_events: history.map((item) => item.statusEvent),
      internalNotes: []
    };
  });
  const workOrderYear = new Date().getFullYear();
  const workOrders = [
    {
      id: "work-order-seed-1",
      complaintId: "complaint-001",
      number: `WO-${workOrderYear}-0001`,
      contractor: "Civic Works Team",
      workType: "Footpath repair",
      estimatedStartDate: isoDaysFromNow(1).slice(0, 10),
      estimatedCompletionDate: isoDaysFromNow(3).slice(0, 10),
      estimatedCost: 1250,
      notes: "Inspect the uneven section and level the affected paving.",
      status: "Issued",
      createdBy: "officer-1",
      createdAt: isoDaysFromNow(-1),
      history: []
    },
    {
      id: "work-order-seed-2",
      complaintId: "complaint-004",
      number: `WO-${workOrderYear}-0002`,
      contractor: "Street Lighting Team",
      workType: "Lamp replacement",
      estimatedStartDate: isoDaysFromNow(-2).slice(0, 10),
      estimatedCompletionDate: isoDaysFromNow(-1).slice(0, 10),
      estimatedCost: null,
      notes: "Check the lamp circuit and replace the failed unit if needed.",
      status: "In progress",
      createdBy: "officer-3",
      createdAt: isoDaysFromNow(-3),
      history: []
    },
    {
      id: "work-order-seed-3",
      complaintId: "complaint-011",
      number: `WO-${workOrderYear}-0003`,
      contractor: "Road Maintenance Team",
      workType: "Pothole repair",
      estimatedStartDate: isoDaysFromNow(2).slice(0, 10),
      estimatedCompletionDate: isoDaysFromNow(4).slice(0, 10),
      estimatedCost: 800,
      notes: "Mark the area and schedule a surface repair.",
      status: "Draft",
      createdBy: "officer-1",
      createdAt: isoDaysFromNow(0),
      history: []
    }
  ];
  complaints.forEach((complaint, index) => {
    complaint.location = [
      "Oak Street", "River Road", "Market Square", "Hill View", "Central Avenue"
    ][index % 5];
  });
  return {
    version: DATA_VERSION,
    categories: categorySeed.map((category) => ({ ...category })),
    officers: officerSeed.map((officer) => ({
      ...officer,
      assignedCategoryIds: [...officer.assignedCategoryIds]
    })),
    complaints,
    workOrders,
    delayReasons: [
      {
        id: "delay-seed-1",
        complaintId: "complaint-006",
        reason: "Waiting for contractor",
        otherNote: "",
        officerId: "officer-1",
        timestamp: isoDaysFromNow(-1),
        daysOverdueAtRecord: 2
      },
      {
        id: "delay-seed-2",
        complaintId: "complaint-021",
        reason: "Material shortage",
        otherNote: "",
        officerId: "officer-1",
        timestamp: isoDaysFromNow(0),
        daysOverdueAtRecord: 1
      }
    ],
    recurringRootCauseNotes: [],
    audit_events: auditEvents,
    announcements: [
      { id: "announcement-maintenance", message: "System maintenance on Sunday.", dismissedBy: [] }
    ],
    notifications: [
      {
        id: "notification-seed-1",
        officer_id: "officer-1",
        complaint_id: "complaint-011",
        kind: "assignment",
        message: "A complaint in your assigned categories needs attention.",
        timestamp: isoDaysFromNow(-0.02),
        read_at: null
      }
    ]
  };
}
