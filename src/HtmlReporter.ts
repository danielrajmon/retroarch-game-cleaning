import type { FileInfo } from "./GameList.ts";
import { getRegionFlag } from "./Regions.ts";
import { VERSION_MAPPINGS } from "./Version.ts";
import { VALID_LANGUAGES } from "./Language.ts";

export class HtmlReporter {
  public generateHtml(
    platformId: string,
    platformDisplayName: string,
    fileMap: Map<string, FileInfo>,
    availablePlatforms: Array<{ id: string; name: string }> = [],
    removedFolderLabel?: string,
  ): string {
    let keptFiles = 0;
    let removedFiles = 0;
    let filesWithUnknownProps = 0;

    for (const fileInfo of fileMap.values()) {
      const isAccepted = fileInfo.accepted === 1;
      if (fileInfo.removalReason) {
        removedFiles++;
      } else {
        keptFiles++;
      }

      // Count files with unknown/unrecognized properties
      // These are: files without removal reason that have properties (including ERROR)
      // Files with ERROR but also with another removal reason don't count as unknown
      if (fileInfo.properties && fileInfo.properties.length > 0) {
        if (!fileInfo.removalReason && !isAccepted) {
          filesWithUnknownProps++;
        }
      }
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${platformDisplayName} - File Analysis</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: #f5f5f5;
      padding: 20px;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
      background: white;
      padding: 30px;
      border-radius: 8px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    }
    .sticky-header {
      position: sticky;
      top: 0;
      background: white;
      z-index: 11;
      padding-bottom: 15px;
    }
    .sticky-header table {
      margin-top: 0;
    }
    .controls-section {
      position: sticky;
      top: 0;
      background: white;
      z-index: 11;
      padding-bottom: 15px;
    }
    .platform-selector {
      margin-bottom: 15px;
    }
    .platform-selector select {
      padding: 10px 14px;
      border: 1px solid #ddd;
      border-radius: 4px;
      background: white;
      font-size: 16px;
      font-weight: 600;
      color: #333;
      cursor: pointer;
      min-width: 250px;
    }
    .platform-selector select:hover {
      border-color: #007bff;
    }
    .summary {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 6px;
      margin: 15px 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
    }
    .stat {
      padding: 12px;
      background: white;
      border-radius: 4px;
      border-left: 4px solid #007bff;
      cursor: pointer;
      transition: all 0.2s;
    }
    .stat:hover {
      transform: translateY(-2px);
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .stat:active {
      transform: translateY(0);
    }
    .stat.disabled {
      background: #f8f9fa;
      border-left-color: #dee2e6 !important;
    }
    .stat.disabled .stat-value {
      color: #adb5bd;
    }
    .stat.kept { border-left-color: #28a745; }
    .stat.removed { border-left-color: #dc3545; }
    .stat.unknown { border-left-color: #ffc107; }
    .stat-label {
      font-size: 11px;
      color: #666;
      margin-bottom: 3px;
    }
    .stat-value {
      font-size: 18px;
      font-weight: bold;
      color: #333;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 20px;
    }
    th {
      background: #343a40;
      color: white;
      padding: 8px 10px;
      text-align: left;
      font-weight: 600;
      font-size: 12px;
      position: sticky;
      top: 135px;
      z-index: 10;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #e9ecef;
      font-size: 12px;
    }
    td.filename {
      font-size: 11px;
    }
    td.title {
      font-size: 12px;
      max-width: 250px;
      word-break: break-word;
    }
    td.region-cell {
      text-align: center;
      font-size: 11px;
    }
    td.version-cell {
      text-align: center;
      font-size: 11px;
      font-weight: 600;
      color: #007bff;
    }
    td.language-cell {
      text-align: center;
      font-size: 10px;
      font-weight: 600;
      color: #007bff;
    }
    td.properties-cell {
      font-size: 10px;
      color: #666;
    }
    td.properties-cell.has-warnings {
      background: #fff3cd;
      border-left: 3px solid #ffc107;
      font-weight: 500;
      color: #856404;
    }
    td.status {
      text-align: center;
      font-size: 11px;
    }
    tr:hover {
      background: #f8f9fa;
    }
    .kept {
      color: #28a745;
    }
    .removed {
      color: #dc3545;
    }
    .reason {
      display: inline-block;
      padding: 3px 6px;
      border-radius: 10px;
      font-size: 10px;
      font-weight: 500;
      background: #dc3545;
      color: white;
    }
    .region {
      font-size: 10px;
      font-weight: 600;
      color: #333;
      cursor: help;
    }
    .warning-badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 10px;
      font-size: 9px;
      font-weight: 700;
      background: #ffc107;
      color: #212529;
      margin-right: 5px;
      text-transform: uppercase;
    }
    .controls {
      display: flex;
      gap: 15px;
      margin: 20px 0;
      align-items: center;
    }
    .actions {
      display: flex;
      gap: 12px;
      align-items: center;
      margin: 15px 0 5px;
    }
    .action-button {
      padding: 10px 14px;
      border-radius: 4px;
      border: 1px solid #dc3545;
      background: #dc3545;
      color: white;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
    }
    .action-button:hover {
      filter: brightness(0.95);
    }
    .action-button:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }
    .action-note {
      font-size: 12px;
      color: #666;
    }
    .controls label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      user-select: none;
    }
    .controls input[type="checkbox"] {
      cursor: pointer;
      width: 18px;
      height: 18px;
    }
    tr.hidden-row {
      display: none;
    }
    .hidden-column {
      display: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="controls-section">
      ${availablePlatforms.length > 0 ? `
      <div class="platform-selector">
        <select id="platformSelect">
          ${availablePlatforms.map(p =>
      `<option value="${p.id}" ${p.id === platformId ? 'selected' : ''}>${p.name}</option>`
    ).join('')}
        </select>
      </div>
      ` : ''}
      
      <div class="summary">
        <div class="stat" id="statAll" title="Click to show all files">
          <div class="stat-label">All</div>
          <div class="stat-value">${fileMap.size}</div>
        </div>
        <div class="stat kept" id="statKept" title="Click to show only files to keep">
          <div class="stat-label">Keep</div>
          <div class="stat-value">${keptFiles}</div>
        </div>
        <div class="stat removed" id="statRemoved" title="Click to show only files to remove">
          <div class="stat-label">Remove</div>
          <div class="stat-value">${removedFiles}</div>
        </div>
        <div class="stat unknown" id="statUnknown" title="Click to show only unknown properties">
          <div class="stat-label">Unknown</div>
          <div class="stat-value">${filesWithUnknownProps}</div>
        </div>
      </div>
      ${filesWithUnknownProps === 0 ? `
      <div class="actions">
        <button
          class="action-button"
          id="moveRemovedButton"
          data-platform-id="${platformId}"
          ${removedFiles === 0 ? 'disabled' : ''}
          title="${removedFiles === 0 ? 'No removed files to move' : 'Move removed files to a separate folder'}"
        >
          Move removed files (${removedFiles})
        </button>
        <div class="action-note">Destination: ${removedFolderLabel ?? `${platformDisplayName} - removed`}</div>
      </div>
      ` : ''}
    </div>

    <table>
      <thead>
        <tr>
          <th style="width: 200px;">Filename</th>
          <th style="width: 200px;">Title</th>
          <th style="width: 100px;">Region</th>
          <th style="width: 60px;">Version</th>
          <th style="width: 100px;">Language</th>
          <th style="width: 200px;">Properties</th>
          <th id="statusHeader" style="width: 120px;">Status</th>
        </tr>
      </thead>
      <tbody>
`;

    const lines = [html];

    const sortedFiles = Array.from(fileMap.entries()).sort((a, b) => {
      return a[0].localeCompare(b[0]);
    });

    for (const [filename, fileInfo] of sortedFiles) {
      const rowClass = fileInfo.removalReason ? "removed" : "kept";
      let statusHtml = "";

      if (fileInfo.removalReason) {
        statusHtml = `<span class="reason">${fileInfo.removalReason}</span>`;
      }

      const dataAttr = fileInfo.removalReason ? 'data-removed="true"' : 'data-kept="true"';
      const regionFlag = fileInfo.region ? getRegionFlag(fileInfo.region) : "";
      const regionHtml = fileInfo.region ? `<span class="region" title="${fileInfo.region}">${regionFlag}</span>` : "";
      const titleHtml = fileInfo.title || "";
      const versionHtml = fileInfo.version ? fileInfo.version.toFixed(1) : "";
      const languageHtml = fileInfo.language && fileInfo.language.length > 0
        ? fileInfo.language.join(', ')
        : "";
      const isAccepted = fileInfo.accepted === 1;
      const hasUnknownProps = fileInfo.properties && fileInfo.properties.length > 0;
      const hasUnrecognizedProps = !isAccepted
        && ((!fileInfo.removalReason && hasUnknownProps)
          || (fileInfo.properties?.includes("ERROR") && !fileInfo.removalReason));

      // Filter out handled properties (versions and languages) for display
      // Only show properties for files without a removal reason (kept files and unknown duplicates)
      const unhandledProperties = !fileInfo.removalReason ? (fileInfo.properties?.filter(prop => {
        if (prop === "ERROR") return true; // Always show ERROR for unknown duplicates
        if (VALID_LANGUAGES.has(prop)) return false; // Filter out languages
        if (Object.keys(VERSION_MAPPINGS).some(v => v.toLowerCase() === prop.toLowerCase())) return false; // Filter out versions
        return true;
      }) || []) : [];

      const displayProperties = isAccepted
        ? unhandledProperties.filter(prop => prop !== "ERROR")
        : unhandledProperties;

      const propertiesCellClass = !isAccepted && displayProperties.length > 0
        ? "properties-cell has-warnings"
        : "properties-cell";

      let propertiesHtml = "";
      if (displayProperties.length > 0) {
        const badge = !isAccepted ? '<span class="warning-badge">⚠</span>' : '';
        propertiesHtml = `${badge}${displayProperties.join(' / ')}`;
      }

      // Add ignored properties (grayed out)
      if (fileInfo.ignored && fileInfo.ignored.length > 0) {
        const ignoredHtml = `<span style="color: #aaa; font-style: italic;">${fileInfo.ignored.join(' / ')}</span>`;
        propertiesHtml = propertiesHtml ? `${propertiesHtml} / ${ignoredHtml}` : ignoredHtml;
      }

      // Build data attributes for row filtering
      let rowDataAttr = dataAttr;
      // Never mark accepted files as unknown
      if (!isAccepted && hasUnrecognizedProps) {
        rowDataAttr += ' data-unknown="true"';
      }
      if (isAccepted) {
        rowDataAttr += ' data-accepted="true"';
      }

      lines.push(`        <tr ${rowDataAttr}>
          <td class="filename ${rowClass}">${filename}</td>
          <td class="title ${rowClass}">${titleHtml}</td>
          <td class="region-cell">${regionHtml}</td>
          <td class="version-cell">${versionHtml}</td>
          <td class="language-cell">${languageHtml}</td>
          <td class="${propertiesCellClass}">${propertiesHtml}</td>
          <td class="status status-column">${statusHtml}</td>
        </tr>
`);
    }

    lines.push(`      </tbody>
    </table>
  </div>
  <script>
    const statKept = document.getElementById('statKept');
    const statRemoved = document.getElementById('statRemoved');
    const statUnknown = document.getElementById('statUnknown');
    
    const keptRows = document.querySelectorAll('tr[data-kept]');
    const removedRows = document.querySelectorAll('tr[data-removed]');
    const statusHeader = document.getElementById('statusHeader');
    const statusCells = document.querySelectorAll('.status-column');
    const statAll = document.getElementById('statAll');
    const moveRemovedButton = document.getElementById('moveRemovedButton');
    
    // Platform selector - clear filter state when switching platforms
    const platformSelect = document.getElementById('platformSelect');
    if (platformSelect) {
      platformSelect.addEventListener('change', function() {
        window.location.href = '/' + this.value;
      });
    }
    
    // Get initial filter mode from URL parameter
    const params = new URLSearchParams(window.location.search);
    let currentMode = params.get('filter') || 'all';
    
    // Update URL to reflect current mode
    function updateUrl(mode) {
      const newUrl = mode === 'all' 
        ? window.location.pathname
        : window.location.pathname + '?filter=' + mode;
      window.history.replaceState({}, '', newUrl);
    }

    function updateRowVisibility() {
      // Update stat button states
      statAll.classList.toggle('disabled', currentMode !== 'all');
      statKept.classList.toggle('disabled', currentMode !== 'keep');
      statRemoved.classList.toggle('disabled', currentMode !== 'remove');
      statUnknown.classList.toggle('disabled', currentMode !== 'unknown');
      
      // Toggle status column visibility - show in 'all' and 'remove' modes
      if (currentMode === 'remove' || currentMode === 'all') {
        statusHeader.classList.remove('hidden-column');
        statusCells.forEach(cell => cell.classList.remove('hidden-column'));
      } else {
        statusHeader.classList.add('hidden-column');
        statusCells.forEach(cell => cell.classList.add('hidden-column'));
      }
      
      // Show/hide rows based on current mode
      keptRows.forEach(row => {
        const hasUnknown = row.hasAttribute('data-unknown');
        const isAccepted = row.hasAttribute('data-accepted');
        let shouldShow = false;
      
        if (currentMode === 'all') {
          shouldShow = !isAccepted;
        } else if (currentMode === 'keep') {
          shouldShow = !hasUnknown && !isAccepted;
        } else if (currentMode === 'unknown') {
          shouldShow = hasUnknown && !isAccepted;
        }
      
        row.classList.toggle('hidden-row', !shouldShow);
      });

      removedRows.forEach(row => {
        const hasUnknown = row.hasAttribute('data-unknown');
        let shouldShow = false;
        
        if (currentMode === 'all') {
          shouldShow = true;
        } else if (currentMode === 'remove') {
          shouldShow = !hasUnknown;
        } else if (currentMode === 'unknown') {
          shouldShow = hasUnknown;
        }
        
        row.classList.toggle('hidden-row', !shouldShow);
      });
    }
    
    statAll.addEventListener('click', function() {
      currentMode = 'all';
      updateUrl('all');
      updateRowVisibility();
    });
    
    statKept.addEventListener('click', function() {
      currentMode = 'keep';
      updateUrl('keep');
      updateRowVisibility();
    });

    statRemoved.addEventListener('click', function() {
      currentMode = 'remove';
      updateUrl('remove');
      updateRowVisibility();
    });

    statUnknown.addEventListener('click', function() {
      currentMode = 'unknown';
      updateUrl('unknown');
      updateRowVisibility();
    });

    // Apply initial filter state
    updateRowVisibility();

    if (moveRemovedButton) {
      moveRemovedButton.addEventListener('click', async function() {
        const button = moveRemovedButton;
        const platformId = button.getAttribute('data-platform-id');
        if (!platformId) return;
        if (!window.confirm('Move removed files to the "- removed" folder?')) return;

        const originalText = button.textContent || '';
        button.textContent = 'Moving...';
        button.setAttribute('disabled', 'true');

        try {
          const response = await fetch('/move-removed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ platformId })
          });

          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            const message = payload && payload.error ? payload.error : 'Failed to move removed files';
            throw new Error(message);
          }

          const movedCount = payload && typeof payload.movedCount === 'number' ? payload.movedCount : 0;
          const destination = payload && payload.destination ? payload.destination : 'removed folder';
          window.alert('Moved ' + movedCount + ' file(s) to ' + destination + '.');
          window.location.reload();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          window.alert('Move failed: ' + message);
        } finally {
          button.textContent = originalText;
          button.removeAttribute('disabled');
        }
      });
    }

    // Hot reload using Server-Sent Events
    let eventSource = null;
    let reconnectAttempts = 0;
    const reconnectInterval = 1000; // 1 second
    let wasConnected = false;
    let reconnectTimer = null;
    let isPageUnloading = false;
    
    function connectToHotReload() {
      // Don't reconnect if page is unloading
      if (isPageUnloading) {
        return;
      }
      
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      
      try {
        eventSource = new EventSource('/events');
        
        eventSource.onopen = function() {
          console.log('✅ Hot reload connected');
          var shouldReload = wasConnected && reconnectAttempts > 0;
          wasConnected = true;
          reconnectAttempts = 0;
          
          // If we reconnected after a disconnect, backend probably restarted
          if (shouldReload) {
            setTimeout(function() {
              console.log('🔄 Backend reconnected, reloading page...');
              window.location.reload();
            }, 100);
          }
        };
        
        eventSource.onmessage = function(event) {
          if (event.data === 'reload') {
            console.log('🔄 Reloading page...');
            window.location.reload();
          }
        };
        
        eventSource.onerror = function() {
          if (isPageUnloading) {
            return;
          }
          
          console.warn('⚠️  Hot reload connection lost, reconnecting in 1 second...');
          if (eventSource) {
            eventSource.close();
          }
          eventSource = null;
          reconnectAttempts++;
          
          // Clear any existing reconnect timer
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
          }
          
          // Retry connection every second
          reconnectTimer = setTimeout(connectToHotReload, reconnectInterval);
        };
      } catch (error) {
        console.error('Failed to connect to hot reload:', error);
        if (!isPageUnloading) {
          reconnectTimer = setTimeout(connectToHotReload, reconnectInterval);
        }
      }
    }
    
    // Clean up EventSource when navigating away
    window.addEventListener('beforeunload', function() {
      isPageUnloading = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    });
    
    // Also clean up on page hide (for back/forward navigation)
    window.addEventListener('pagehide', function() {
      isPageUnloading = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    });
    
    connectToHotReload();
  </script>
</body>
</html>`);

    return lines.join("");
  }
}
