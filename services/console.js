console.log('machineAssignmentsPerSection update', {
  orderId,
  itemId,
  machineId,
  sectionFilter,
  newAssignments,
  updatedItem: updatedOrder.items.find(i => i.id === itemId)?.machineAssignmentsPerSection
});