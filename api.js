const API_URL = "";

async function apiRequest(action, data) {
    if (!API_URL) {
        throw new Error("Server not connected yet");
    }

    const response = await fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify({ action, data })
    });

    let reply;
    try {
        reply = await response.json();
    } catch {
        throw new Error("Server returned an invalid response");
    }

    if (!reply || reply.ok !== true) {
        throw new Error(reply?.error || "Request failed");
    }

    return reply.data;
}
