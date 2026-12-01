const sameInstant = (a, b) => new Date(a).getTime() === new Date(b).getTime();

export function buildRecentActivity(reports = [], routes = [], limit = 10) {
  const reportItems = reports.map((r) => {
    const isNew = sameInstant(r.reportedAt, r.lastModified);
    return {
      type: "report",
      id: String(r._id),
      action: isNew ? "created" : "updated",
      summary: isNew
        ? `${r.userId?.fullName || "A user"} reported ${r.wasteType} waste${r.city ? ` in ${r.city}` : ""}`
        : `Report (${r.wasteType}${r.city ? `, ${r.city}` : ""}) updated`,
      status: r.status,
      timestamp: r.lastModified,
    };
  });

  const routeItems = routes.map((r) => {
    const isNew = sameInstant(r.creationDate, r.lastModified);
    const stopCount = r.stops?.length ?? 0;
    return {
      type: "route",
      id: String(r._id),
      action: isNew ? "created" : "updated",
      summary: isNew
        ? `Route created for ${r.city} (${stopCount} stop${stopCount !== 1 ? "s" : ""})`
        : `Route for ${r.city} updated`,
      status: r.status,
      timestamp: r.lastModified,
    };
  });

  return [...reportItems, ...routeItems]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, limit);
}