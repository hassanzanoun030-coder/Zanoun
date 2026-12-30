# Test Plan - Supply Request & Purchase Order Enhancement

## Test Scope
Testing the new auto-fill functionality and MaterialPrice update features in Zanoun v1.1.1

---

## Test Execution Environment

### System Requirements:
- OS: Windows 10/11
- Node.js: v16+
- React: 18+
- TypeScript: 5.0+
- Browser: Chrome/Edge (latest)

### Setup:
```bash
cd d:\zanoun 1.1.1
npm install
npm run dev
```

---

## Test Cases

### Module 1: CreateSupplyRequestModal - Auto-fill Item Details

#### TC-1.1: Suggestions Dropdown Appears
**Preconditions:**
- Orders page open
- Create Supply Request modal open
- At least one MaterialPrice entry exists in database

**Steps:**
1. Click on Item Name field
2. Type first few letters of material name
3. Observe suggestion dropdown

**Expected Result:**
- ✓ Dropdown appears below input
- ✓ Suggestions filtered by search term
- ✓ Shows up to 5 items
- ✓ Displays material name and price

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-1.2: Price Auto-fills on Selection
**Preconditions:**
- Suggestions dropdown visible
- MaterialPrice has name, price, and unit

**Steps:**
1. Click on suggestion item
2. Observe Item Name field
3. Check Unit field
4. Check Unit Price field
5. Verify Tax calculation
6. Verify Total cost calculation

**Expected Result:**
- ✓ Item Name filled with selected material
- ✓ Unit auto-filled from MaterialPrice
- ✓ Unit Price populated correctly
- ✓ Tax calculated: unitPrice × quantity × (defaultTax/100)
- ✓ Total Cost calculated: (unitPrice × quantity) × (1 + defaultTax/100)

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-1.3: Auto-add New Row
**Preconditions:**
- Last item row is empty
- New item name typed in last row

**Steps:**
1. Click on last item's Name field
2. Type a material name from dropdown
3. Click on suggestion
4. Observe rows below

**Expected Result:**
- ✓ Current row fills with data
- ✓ New empty row automatically added
- ✓ Add button (+) still works

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-1.4: Manual Price Edit Works
**Preconditions:**
- Item selected with auto-filled price
- Item quantity entered

**Steps:**
1. Click on Unit Price field
2. Change value to different number
3. Press Tab or click elsewhere
4. Check Total and Tax recalculate

**Expected Result:**
- ✓ Unit Price editable
- ✓ Tax recalculated immediately
- ✓ Total Cost recalculated immediately
- ✓ Original price not modified in database

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 2: Purchasing - Item Receive with Price Suggestions

#### TC-2.1: MaterialPrice Suggestions Show Prices
**Preconditions:**
- Purchase Order open
- "Receive Items" form visible
- MaterialPrice entries exist

**Steps:**
1. Click Item Name field in receive form
2. Start typing material name
3. Observe suggestions dropdown
4. Check for prices displayed

**Expected Result:**
- ✓ Dropdown appears with suggestions
- ✓ Price displayed next to material name
- ✓ Suggestions sorted (MaterialPrice first, Products after)
- ✓ Color coding (blue for MaterialPrice, green for Products)

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-2.2: Unit Auto-fills from MaterialPrice
**Preconditions:**
- MaterialPrice has unit field filled
- Suggestions dropdown visible

**Steps:**
1. Click on MaterialPrice suggestion
2. Verify Unit field populated
3. Verify Unit Price field populated
4. Verify Supplier field populated (if available)

**Expected Result:**
- ✓ Unit field auto-filled from MaterialPrice
- ✓ Unit Price field auto-filled from MaterialPrice
- ✓ Supplier field populated (if exists)
- ✓ All other fields can be edited manually

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 3: MaterialPrice Update on Receipt

#### TC-3.1: MaterialPrice Updated When Price Differs
**Preconditions:**
- MaterialPrice entry exists: "Steel" at 100 SAR
- Purchase Order item for "Steel" at 100 SAR
- User receives items

**Steps:**
1. Open Purchase Order
2. Click "Receive Items"
3. Select "Steel" from suggestions
4. Unit Price auto-fills: 100 SAR
5. Change Unit Price to 95 SAR (discount)
6. Enter Quantity: 10
7. Click "Confirm Receipt"
8. Check success message
9. Open Inventory → Price Update tab
10. Search for "Steel"

**Expected Result:**
- ✓ Success message: "Items received successfully and prices updated"
- ✓ MaterialPrice updated from 100 → 95 SAR
- ✓ lastUpdated timestamp set to current date/time
- ✓ Product stock increased by 10
- ✓ Product cost updated to 95 SAR

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-3.2: MaterialPrice Created for New Item
**Preconditions:**
- Item name not in MaterialPrice database
- Item not in Products database
- User receives new item

**Steps:**
1. Open Purchase Order
2. Click "Receive Items"
3. Type new material name: "New Material"
4. Unit Price: 50
5. Unit: kg
6. Quantity: 5
7. Supplier: "New Supplier"
8. Click "Confirm Receipt"
9. Check success message
10. Open Inventory → Price Update tab
11. Search for "New Material"

**Expected Result:**
- ✓ No suggestions appear (new item)
- ✓ Manual entry allowed
- ✓ Success message shown
- ✓ New MaterialPrice created in database
- ✓ New Product created with stock=5
- ✓ New Supplier created (auto-registration)
- ✓ lastUpdated timestamp set

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-3.3: MaterialPrice Not Updated If Price Same
**Preconditions:**
- MaterialPrice: "Aluminum" at 80 SAR
- Receive same item at 80 SAR

**Steps:**
1. Open Purchase Order
2. Receive "Aluminum" items
3. Unit Price: 80 SAR (same as stored)
4. Quantity: 5
5. Click "Confirm Receipt"
6. Check success message
7. Note MaterialPrice lastUpdated timestamp before
8. Verify MaterialPrice unchanged after

**Expected Result:**
- ✓ Success message shown
- ✓ Product stock increased by 5
- ✓ MaterialPrice NOT updated (same price)
- ✓ lastUpdated timestamp unchanged
- ✓ No unnecessary database writes

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 4: Integration & Workflow

#### TC-4.1: Complete Workflow - Supply Request to Receipt
**Preconditions:**
- Manufacturing order created
- MaterialPrice entries exist: "Steel 100 SAR", "Aluminum 80 SAR"

**Steps:**
1. Create Supply Request for order
2. Select "Steel" → Auto-fills price 100 SAR
3. Select "Aluminum" → Auto-fills price 80 SAR
4. Set quantities: Steel=10, Aluminum=5
5. Send Supply Request
6. Observe PurchaseRequest creation
7. Create PurchaseOrder from request
8. Verify prices transferred
9. Receive Steel at 95 SAR (negotiated discount)
10. Receive Aluminum at 80 SAR
11. Verify MaterialPrice updated for Steel only

**Expected Result:**
- ✓ Supply request has correct prices
- ✓ Purchase order has same prices
- ✓ Stock updated correctly
- ✓ MaterialPrice updated only for Steel (95 SAR)
- ✓ MaterialPrice unchanged for Aluminum (80 SAR)
- ✓ All calculations accurate

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-4.2: Multiple Items Bulk Receipt
**Preconditions:**
- Purchase Order has 3 items
- MaterialPrices exist for all items

**Steps:**
1. Click "Receive All Available" button
2. Observe form pre-filled with items
3. Modify prices for some items
4. Submit receipt
5. Verify all items processed
6. Verify all prices updated correctly

**Expected Result:**
- ✓ All items processed in single operation
- ✓ Each price updated individually if different
- ✓ Stock updated for all items
- ✓ Single success message
- ✓ No database errors

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 5: Data Integrity & Edge Cases

#### TC-5.1: Special Characters in Material Name
**Preconditions:**
- MaterialPrice with name: "Stainless Steel (316L)"

**Steps:**
1. Try to search for material with special chars
2. Try exact match
3. Try partial match
4. Verify suggestion appears

**Expected Result:**
- ✓ Special characters handled correctly
- ✓ Search works with full name
- ✓ Search works with partial name
- ✓ No database errors
- ✓ Price displays correctly

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-5.2: Case-Insensitive Matching
**Preconditions:**
- MaterialPrice: "Steel Bars"

**Steps:**
1. Search: "steel bars"
2. Search: "STEEL BARS"
3. Search: "Steel BARS"
4. Verify all match same material

**Expected Result:**
- ✓ All search variations return same suggestion
- ✓ Auto-fill uses correct stored name
- ✓ Price update uses case-insensitive match
- ✓ No duplicate entries created

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-5.3: Zero Price Handling
**Preconditions:**
- MaterialPrice with price = 0
- Receive item with price = 0

**Steps:**
1. Try to receive item with 0 price
2. Check MaterialPrice creation logic
3. Verify validation

**Expected Result:**
- ✓ Zero price NOT accepted (validation)
- ✓ Form shows error message
- ✓ MaterialPrice not created
- ✓ User prompted to enter valid price

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-5.4: Negative Price Rejection
**Preconditions:**
- Try to enter negative price

**Steps:**
1. Enter negative value in Unit Price field
2. Try to submit
3. Check validation

**Expected Result:**
- ✓ Negative price rejected
- ✓ Error message shown
- ✓ Form not submitted
- ✓ MaterialPrice not created

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 6: UI/UX & Responsiveness

#### TC-6.1: RTL Display (Arabic)
**Preconditions:**
- Settings language set to Arabic
- Page reloaded

**Steps:**
1. Navigate to Orders page
2. Open Create Supply Request
3. Open Suggestions dropdown
4. Check text alignment
5. Check button placement
6. Check dropdown positioning

**Expected Result:**
- ✓ All text right-aligned
- ✓ Suggestions dropdown positioned correctly
- ✓ Price displayed on left (RTL order)
- ✓ All labels in Arabic
- ✓ No text overlap

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-6.2: LTR Display (English)
**Preconditions:**
- Settings language set to English
- Page reloaded

**Steps:**
1. Navigate to Orders page
2. Open Create Supply Request
3. Check text alignment
4. Check dropdown display
5. Check responsive layout

**Expected Result:**
- ✓ All text left-aligned
- ✓ Dropdown positioned correctly
- ✓ Price displayed on right
- ✓ All labels in English
- ✓ No text overlap

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-6.3: Mobile Responsive
**Preconditions:**
- Test on mobile device (375px width)
- Supply request form open

**Steps:**
1. Check form layout on mobile
2. Check dropdown visibility
3. Check input field sizes
4. Check button accessibility
5. Test touch interaction

**Expected Result:**
- ✓ Form adapts to mobile width
- ✓ Dropdown visible and usable
- ✓ Input fields appropriately sized
- ✓ Buttons easily tappable
- ✓ No horizontal scroll needed

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 7: Performance

#### TC-7.1: Dropdown Performance (Large Dataset)
**Preconditions:**
- MaterialPrice table has 1000+ entries
- Create Supply Request open

**Steps:**
1. Click Item Name field
2. Type search term
3. Measure dropdown appear time
4. Type more specific term
5. Measure filter time

**Expected Result:**
- ✓ Dropdown appears in <200ms
- ✓ Filtering completes in <100ms
- ✓ Smooth animation
- ✓ No lag or stutter
- ✓ Max 5 suggestions shown

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-7.2: Database Update Performance
**Preconditions:**
- 100 MaterialPrice entries exist
- Receive 10 items with different prices

**Steps:**
1. Start receiving items
2. Measure each update operation
3. Check database response time
4. Monitor memory usage
5. Measure total completion time

**Expected Result:**
- ✓ Each update <50ms
- ✓ No noticeable lag in UI
- ✓ Memory usage stable
- ✓ All updates complete successfully
- ✓ No connection errors

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

### Module 8: Error Handling

#### TC-8.1: Database Connection Error
**Preconditions:**
- Database temporarily unavailable

**Steps:**
1. Try to receive items
2. Observe error handling
3. Check error message
4. Try again after reconnect

**Expected Result:**
- ✓ Graceful error handling
- ✓ User-friendly error message
- ✓ Form data preserved
- ✓ Retry option available
- ✓ No application crash

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

#### TC-8.2: Invalid Material Name
**Preconditions:**
- Try to enter invalid/suspicious material name

**Steps:**
1. Enter special SQL characters: `'; DROP TABLE--`
2. Try to submit
3. Check validation/escaping
4. Verify no SQL injection

**Expected Result:**
- ✓ Input properly escaped
- ✓ Stored safely in database
- ✓ No SQL injection
- ✓ No application error
- ✓ Data integrity maintained

**Actual Result:** ___________

**Status:** ☐ PASS ☐ FAIL

---

## Test Summary

### Test Execution Date: __________

### Results Summary:
- **Total Test Cases**: 24
- **Passed**: _____ 
- **Failed**: _____ 
- **Skipped**: _____ 
- **Pass Rate**: _____%

### Issues Found:

| ID | Issue | Severity | Status |
|----|-------|----------|--------|
| ... | ... | ... | ... |

### Recommendations:

1. ___________
2. ___________
3. ___________

### Sign-off:

**Tested by:** __________  
**Date:** __________  
**Status:** ☐ APPROVED ☐ NEEDS FIXES

**Approved by:** __________  
**Date:** __________

---

## Regression Testing

### Areas to Retest:
- [ ] Supply Request creation (standard flow)
- [ ] Purchase Order management
- [ ] Product inventory updates
- [ ] Material Price management
- [ ] Reporting functionality
- [ ] Data export features

---

## Known Issues (if any)

1. Issue: _________________
   - Workaround: _________________
   - Status: Open / Closed

---

## Appendix

### A. Test Data Setup

**MaterialPrice Entries for Testing:**
```json
[
  { "materialName": "Steel", "price": 100, "unit": "kg", "supplierName": "Supplier A" },
  { "materialName": "Aluminum", "price": 80, "unit": "kg", "supplierName": "Supplier B" },
  { "materialName": "Copper", "price": 200, "unit": "kg", "supplierName": "Supplier C" }
]
```

### B. Browser DevTools Monitoring

Monitor these metrics during testing:
- Network requests (should be minimal)
- Memory usage (should be stable)
- JavaScript errors (should be zero)
- React warnings (should be minimal)

### C. Database Queries to Monitor

```sql
-- Track MaterialPrice updates
SELECT * FROM materialPrices WHERE lastUpdated > NOW() - INTERVAL 1 HOUR;

-- Track price changes
SELECT materialName, price, lastUpdated FROM materialPrices ORDER BY lastUpdated DESC LIMIT 10;
```

---

## Reference

- Feature Documentation: `SUPPLY_REQUEST_ENHANCEMENT.md`
- Technical Details: `TECHNICAL_IMPLEMENTATION.md`
- Source Code: `pages/Purchasing.tsx`, `components/orders/CreateSupplyRequestModal.tsx`
