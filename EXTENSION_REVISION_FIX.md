# Extension Revision Fix - Based on External Validation

## Problem Identified

Extensions were failing to be added to libraries with a **409 Conflict** error stating they "need to be revised", even though we were revising them via PATCH. The root cause was identified through external validation:

**Extensions require polling the `extension_package` status until it reaches `'succeeded'` before they can be added to libraries.**

## Solution Implemented

### Key Insight from External Validation

Extensions have a different revision workflow than data elements and rules:
1. **PATCH** to revise the extension (same as before)
2. **Poll** the `extension_package` resource until `status === 'succeeded'`
3. Only then can the extension be added to a library

### Changes Made

#### 1. New Function: `reviseExtensionWithPolling()`

Created a specialized function for revising extensions that includes package status polling:

```typescript
export const reviseExtensionWithPolling = async (
  extensionId: string,
  pollIntervalMs: number = 2000,
  pollTimeoutMs: number = 120000
): Promise<any>
```

**What it does:**
1. PATCHes the extension with `meta.action: 'revise'`
2. Fetches the extension to get the `extension_package` ID
3. Polls `GET /extension_packages/{packageId}` every 2 seconds
4. Waits until package `status === 'succeeded'` (or throws on `'failed'` or timeout)
5. Returns the revised extension only after package processing completes

**Polling Logic:**
- Checks package status every 2 seconds (configurable)
- Times out after 2 minutes (configurable)
- Handles 404 errors gracefully (package might not be created immediately)
- Throws error if package status is `'failed'`

#### 2. Updated `reviseResource()` Function

Modified to route extension revisions to the new polling function:

```typescript
export const reviseResource = async (
  resourceType: 'data_elements' | 'rules' | 'extensions',
  resourceId: string
): Promise<any> => {
  // Extensions require special handling with package polling
  if (resourceType === 'extensions') {
    return await reviseExtensionWithPolling(resourceId);
  }
  
  // Data elements and rules use simple PATCH (no polling needed)
  // ... existing logic
}
```

#### 3. Simplified Collection Logic

Updated `getAllPropertyResources()` to use the new polling-based revision:

**Before:** Complex retry logic with manual verification
**After:** Simple call to `reviseResource('extensions', extId)` which handles everything

```typescript
// Simplified collection logic
try {
  const revised = await reviseResource('extensions', extId);
  // If we get here, revision succeeded AND package processing completed
  allExtensions.push(extId);
} catch (reviseError) {
  // Log error and skip
  extensionsNeedingRevision.push(extId);
}
```

## Code Flow

### Extension Installation → Revision → Library Addition

1. **Install Extension**
   ```
   POST /properties/{propertyId}/extensions
   → Extension created
   ```

2. **Immediate Revision (with polling)**
   ```
   PATCH /extensions/{extensionId} (meta.action: 'revise')
   → Poll GET /extension_packages/{packageId} until status === 'succeeded'
   → Extension ready for library
   ```

3. **Collection Before Library Creation**
   ```
   GET /properties/{propertyId}/extensions
   → For each extension: reviseExtensionWithPolling()
   → Collect extension IDs
   ```

4. **Add to Library**
   ```
   POST /libraries/{libraryId}/relationships/extensions
   → Should now succeed (extensions are fully processed)
   ```

## Key Differences from Previous Implementation

| Aspect | Before | After |
|--------|--------|-------|
| **Revision Method** | Simple PATCH | PATCH + Polling |
| **Package Status** | Not checked | Polled until 'succeeded' |
| **Wait Time** | Fixed 2-second delay | Dynamic polling (up to 2 min) |
| **Verification** | Manual re-fetch and check | Built into polling function |
| **Error Handling** | Retry logic in collection | Handled in revision function |

## Expected Behavior

### Console Logs

**During Revision:**
```
[Extension Revision] Revising extension EX123...
[Extension Revision] ✓ PATCH succeeded
[Extension Revision] Starting to poll extension_package status...
[Extension Revision] Found package ID: EP456...
[Extension Revision] Package EP456... status: pending
[Extension Revision] Package EP456... status: processing
[Extension Revision] Package EP456... status: succeeded
[Extension Revision] ✓ Extension package processing succeeded!
```

**During Collection:**
```
[Library]   Processing extension: Core (EX123...)
[Library]     Revising extension with package polling: EX123...
[Library]     ✓ Extension revised and package processing complete, using extension ID: EX123...
```

**During Library Addition:**
```
[Library] Adding 3 extensions to library...
[Library] Extension IDs being added: [EX123..., EX456..., EX789...]
[Library] API Response Status: 200
[Library] ✓ Added 3 extensions to library
```

## Testing Checklist

- [ ] Extensions are revised immediately after installation
- [ ] Package polling completes successfully
- [ ] Extensions can be added to library without 409 errors
- [ ] Timeout errors are handled gracefully
- [ ] Failed package processing throws appropriate errors
- [ ] Multiple extensions are processed correctly

## Notes

1. **Catalog Extensions**: The implementation assumes catalog-installed extensions (Core, ACDL, Web SDK) don't require ZIP file uploads - just the PATCH + polling. If custom extensions with ZIP uploads are needed, that can be added later.

2. **Timeout**: Default timeout is 2 minutes. For very large extensions, this might need to be increased.

3. **Polling Interval**: Default is 2 seconds. This balances responsiveness with API rate limits.

4. **Backward Compatibility**: Data elements and rules still use simple PATCH (no polling needed).

## Files Modified

- `tag-generator/src/services/reactorService.ts`
  - Added `reviseExtensionWithPolling()` function
  - Updated `reviseResource()` to route extensions to polling function
  - Simplified extension collection logic in `getAllPropertyResources()`

## References

- External validation code: `reviseWithPackage.ts` (provided by user)
- Original issue summary: `EXTENSION_LIBRARY_ISSUE_SUMMARY.md`

