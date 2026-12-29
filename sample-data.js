// Exact shared demo data used by the civilian dashboard.
const SAMPLE_DATA = {
    user: {
        id: "resident-01",
        fullName: "Asha Rao",
        email: "asha.rao@example.com",
        phone: "",
        age: "",
        profession: "",
        emailNotifications: true,
        identity: null
    },
    nextReference: 1043,
    categories: [
        {
            name: "Women safety", slug: "women-safety", label: "Women safety",
            department: "Women safety", targetHours: 24, highPriority: true, extraFields: []
        },
        {
            name: "Roads and potholes", slug: "roads-potholes", label: "Roads and potholes",
            department: "Roads and potholes", targetHours: 72, highPriority: false, extraFields: []
        },
        {
            name: "Water supply", slug: "water-supply", label: "Water supply",
            department: "Water supply", targetHours: 24, highPriority: false, extraFields: []
        },
        {
            name: "Sanitation and garbage", slug: "sanitation-garbage", label: "Sanitation and garbage",
            department: "Sanitation and garbage", targetHours: 48, highPriority: false, extraFields: []
        },
        {
            name: "Street lighting", slug: "street-lighting", label: "Street lighting",
            department: "Street lighting", targetHours: 72, highPriority: false, extraFields: []
        },
        {
            name: "Electricity board", slug: "electricity", label: "Electricity board",
            department: "Electricity board", targetHours: 24, highPriority: false,
            extraFields: [
                { id: "electricity-issue", label: "Issue type", type: "select", required: true,
                    options: ["Power cut", "Fallen pole or wire", "Street transformer", "Other"],
                    conditionalNote: "Live wires are dangerous. Keep away and call 112." },
                { id: "consumer-service-number", label: "Consumer service number (optional)", type: "text", required: false }
            ]
        },
        {
            name: "Food adulteration", slug: "food-adulteration", label: "Food adulteration",
            department: "Food safety", targetHours: 48, highPriority: false,
            extraFields: [
                { id: "shop-name", label: "Shop or establishment name", type: "text", required: true },
                { id: "product-name", label: "Product name", type: "text", required: true },
                { id: "purchase-date", label: "Date of purchase", type: "date", required: true },
                { id: "product-photo", label: "Photo of product, label or bill (optional)", type: "file", required: false }
            ]
        },
        {
            name: "Education", slug: "education", label: "Education, school facilities",
            department: "Education", targetHours: 72, highPriority: false,
            extraFields: [
                { id: "school-name", label: "School or college name", type: "text", required: true },
                { id: "education-issue", label: "Issue type", type: "select", required: true,
                    options: ["Building damage", "Toilets", "Drinking water", "Electricity", "Safety near school", "Other"] }
            ]
        },
        {
            name: "Others", slug: "others", label: "Others",
            department: "General civic", targetHours: 48, highPriority: false,
            extraFields: [
                { id: "other-issue", label: "What is the issue about?", type: "textarea", required: true }
            ]
        }
    ],
    complaints: [
        {
            id: "c-1042", reference: "SS-1042", category: "Roads and potholes",
            title: "Deep pothole near Lake Road", description: "A deep pothole has formed beside the pedestrian crossing and is difficult for people to see after dark.",
            address: { street: "Lake Road", landmark: "North bus stop", area: "Indiranagar", pincode: "560001" },
            createdAt: "2026-12-14T09:30:00", status: "In progress", progressStep: 3,
            contactPreference: "email", photoUrl: "", coordinates: null, infoQuestion: "",
            assignedOfficer: { name: "Ravi Kumar", department: "Roads and potholes" },
            statusHistory: [
                { status: "Submitted", date: "2026-12-14T09:30:00", publicMessage: "Your complaint has been received." },
                { status: "Under review", date: "2026-12-14T11:10:00", publicMessage: "The roads department is reviewing the location." },
                { status: "Assigned", date: "2026-12-14T15:40:00", publicMessage: "An officer has been assigned to inspect the site." },
                { status: "In progress", date: "2026-12-15T08:20:00", publicMessage: "Repair work has been scheduled." }
            ],
            resolutionSummary: "", rating: null, replies: []
        },
        {
            id: "c-1041", reference: "SS-1041", category: "Street lighting",
            title: "Street light out near the park", description: "The street light at the park entrance has not been working for several evenings.",
            address: { street: "Garden Street", landmark: "Park entrance", area: "Jayanagar", pincode: "560002" },
            createdAt: "2026-12-15T10:15:00", status: "Submitted", progressStep: 0,
            contactPreference: "email", photoUrl: "", coordinates: null, infoQuestion: "",
            assignedOfficer: null,
            statusHistory: [
                { status: "Submitted", date: "2026-12-15T10:15:00", publicMessage: "Your complaint has been received and is waiting for review." }
            ],
            resolutionSummary: "", rating: null, replies: []
        },
        {
            id: "c-1040", reference: "SS-1040", category: "Water supply",
            title: "Water leak at Market Lane", description: "Water is leaking continuously from a pipe near the corner and flowing into the road.",
            address: { street: "Market Lane", landmark: "Corner grocery", area: "Malleshwaram", pincode: "560003" },
            createdAt: "2026-12-12T08:05:00", status: "Needs information", progressStep: 2,
            contactPreference: "email", photoUrl: "", coordinates: null,
            infoQuestion: "Can you identify which side of the road the leak is on?",
            assignedOfficer: { name: "Meera Nair", department: "Water supply" },
            statusHistory: [
                { status: "Submitted", date: "2026-12-12T08:05:00", publicMessage: "Your complaint has been received." },
                { status: "Under review", date: "2026-12-12T10:20:00", publicMessage: "The water supply department is reviewing your report." },
                { status: "Needs information", date: "2026-12-12T13:45:00", publicMessage: "The officer asked for one more location detail." }
            ],
            resolutionSummary: "", rating: null, replies: []
        },
        {
            id: "c-1039", reference: "SS-1039", category: "Sanitation and garbage",
            title: "Missed waste collection on Cedar Street", description: "Household waste has not been collected at the community collection point for two scheduled days.",
            address: { street: "Cedar Street", landmark: "Community bins", area: "Basavanagudi", pincode: "560004" },
            createdAt: "2026-12-09T07:40:00", status: "Resolved", progressStep: 4,
            contactPreference: "email", photoUrl: "", coordinates: null, infoQuestion: "",
            assignedOfficer: { name: "Arun Das", department: "Sanitation and garbage" },
            statusHistory: [
                { status: "Submitted", date: "2026-12-09T07:40:00", publicMessage: "Your complaint has been received." },
                { status: "Under review", date: "2026-12-09T09:00:00", publicMessage: "The sanitation team is reviewing the missed collection." },
                { status: "In progress", date: "2026-12-10T06:30:00", publicMessage: "A collection team has been assigned." },
                { status: "Resolved", date: "2026-12-10T11:15:00", publicMessage: "The collection point has been cleared." }
            ],
            resolutionSummary: "The waste collection point was cleared and added to the route follow-up.",
            rating: null, replies: []
        },
        {
            id: "c-1038", reference: "SS-1038", category: "Street lighting",
            title: "Broken lamp cover by the library", description: "A lamp cover was damaged beside the library and the exposed fitting needs attention.",
            address: { street: "Library Road", landmark: "Public library", area: "Vijayanagar", pincode: "560005" },
            createdAt: "2026-12-06T16:20:00", status: "Rejected", progressStep: 1,
            contactPreference: "email", photoUrl: "", coordinates: null, infoQuestion: "",
            assignedOfficer: { name: "Sana Iqbal", department: "Street lighting" },
            statusHistory: [
                { status: "Submitted", date: "2026-12-06T16:20:00", publicMessage: "Your complaint has been received." },
                { status: "Rejected", date: "2026-12-07T10:00:00", publicMessage: "The report could not be actioned with the details provided." }
            ],
            resolutionSummary: "", rating: null, replies: []
        },
        {
            id: "c-1037", reference: "SS-1037", category: "Roads and potholes",
            title: "Old road marking request", description: "This older road marking report is closed after the resident withdrew it.",
            address: { street: "Station Road", landmark: "Clock tower", area: "Shivajinagar", pincode: "560006" },
            createdAt: "2026-12-02T12:15:00", status: "Closed", progressStep: 0,
            contactPreference: "email", photoUrl: "", coordinates: null, infoQuestion: "",
            assignedOfficer: null,
            statusHistory: [
                { status: "Submitted", date: "2026-12-02T12:15:00", publicMessage: "Your complaint has been received." },
                { status: "Closed", date: "2026-12-02T14:00:00", publicMessage: "The complaint was withdrawn and closed." }
            ],
            resolutionSummary: "", rating: null, replies: []
        }
    ],
    notifications: [
        { id: "n-1", reference: "SS-1042", text: "SS-1042 is now In progress.", date: "2026-12-15T08:20:00", unread: true },
        { id: "n-2", reference: "SS-1040", text: "SS-1040 needs one more location detail.", date: "2026-12-12T13:45:00", unread: true },
        { id: "n-3", reference: "SS-1039", text: "SS-1039 has been resolved.", date: "2026-12-10T11:15:00", unread: false }
    ]
};
