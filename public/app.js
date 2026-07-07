// Global State
let candidateProfiles = [];
let selectedProfile = null;
let selectedPortal = 'breezy'; // default
let currentJobs = [];

// Portal Registry Definition (matches backend api-clients)
const portals = [
  { id: 'breezy', name: 'Breezy HR (OneBridge)', type: 'live', desc: 'Live candidate application and requisition fetching' },
  { id: 'oracle', name: 'JPMC (Oracle Cloud)', type: 'live', desc: 'Live requisitions querying and registration payload' },
  { id: 'indeed', name: 'Indeed.com', type: 'sim', desc: 'Indeed Apply API payload schema generator' },
  { id: 'techfetch', name: 'TechFetch.com', type: 'sim', desc: 'TechFetch candidate registration API' },
  { id: 'infosys', name: 'Infosys (Careers)', type: 'sim', desc: 'Infosys global candidate index API' },
  { id: 'capgemini', name: 'Capgemini', type: 'sim', desc: 'Capgemini global recruiting REST API' },
  { id: 'randstad', name: 'Randstad USA', type: 'sim', desc: 'Randstad applicant tracking endpoints' },
  { id: 'apex', name: 'Apex Systems', type: 'sim', desc: 'Apex Systems candidate submittal REST API' },
  { id: 'judge', name: 'The Judge Group', type: 'sim', desc: 'Judge career portal candidate submission API' },
  { id: 'experis', name: 'Experis Jobs', type: 'sim', desc: 'Experis recruiting workflow REST integration' }
];

// Elements
const profileSelect = document.getElementById('profile-select');
const candNameInput = document.getElementById('cand-name');
const candEmailInput = document.getElementById('cand-email');
const candPhoneInput = document.getElementById('cand-phone');
const candSummaryInput = document.getElementById('cand-summary');
const candSkillsInput = document.getElementById('cand-skills');
const experienceList = document.getElementById('experience-list');
const educationList = document.getElementById('education-list');
const resumeFileInput = document.getElementById('resume-file');
const fileNameBadge = document.getElementById('file-name-badge');

const portalsContainer = document.getElementById('portals-container');
const searchKeywordInput = document.getElementById('search-keyword');
const searchBtn = document.getElementById('search-btn');
const jobsTbody = document.getElementById('jobs-tbody');
const terminalConsole = document.getElementById('terminal-console');
const clearLogsBtn = document.getElementById('clear-logs-btn');

// Initial Setup
document.addEventListener('DOMContentLoaded', async () => {
  setupPortals();
  await loadProfiles();
  setupEventListeners();
});

// Setup target portals grid cards
function setupPortals() {
  portalsContainer.innerHTML = '';
  portals.forEach(p => {
    const card = document.createElement('div');
    card.className = `portal-card ${p.id === selectedPortal ? 'active' : ''}`;
    card.dataset.id = p.id;
    card.innerHTML = `
      <div class="portal-name">${p.name}</div>
      <div class="portal-type-badge ${p.type}">${p.type === 'live' ? 'LIVE API' : 'SIMULATION'}</div>
    `;
    card.addEventListener('click', () => selectPortal(p.id));
    portalsContainer.appendChild(card);
  });
}

function selectPortal(portalId) {
  selectedPortal = portalId;
  document.querySelectorAll('.portal-card').forEach(card => {
    card.classList.toggle('active', card.dataset.id === portalId);
  });
  
  // Clear jobs and print info to terminal
  jobsTbody.innerHTML = `
    <tr>
      <td colspan="5" class="empty-state">Selected ${portals.find(p => p.id === portalId).name}. Click Search to fetch job requisitions.</td>
    </tr>
  `;
  
  logSystemMessage(`Switched target portal to: ${portals.find(p => p.id === portalId).name}. ready for API interaction.`);
}

// Load candidate profiles from Express API
async function loadProfiles() {
  try {
    const response = await fetch('/api/profiles');
    candidateProfiles = await response.json();
    
    profileSelect.innerHTML = '';
    candidateProfiles.forEach(p => {
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = p.title;
      profileSelect.appendChild(option);
    });

    if (candidateProfiles.length > 0) {
      renderProfile(candidateProfiles[0]);
    }
  } catch (err) {
    logSystemMessage(`Error loading profiles: ${err.message}`, 'error');
  }
}

// Render profile data in editable forms
function renderProfile(profile) {
  selectedProfile = profile;
  candNameInput.value = profile.name;
  candEmailInput.value = profile.email;
  candPhoneInput.value = profile.phone;
  candSummaryInput.value = profile.summary;
  candSkillsInput.value = profile.skills.join(', ');
  
  // Render Experience list items
  experienceList.innerHTML = '';
  profile.experience.forEach(exp => {
    const item = document.createElement('div');
    item.className = 'nested-item';
    item.innerHTML = `
      <div class="nested-item-header">
        <span>${exp.role}</span>
        <span class="job-badge">${exp.start} to ${exp.end}</span>
      </div>
      <div class="nested-item-sub">${exp.company}</div>
      <div class="nested-item-desc">${exp.description}</div>
    `;
    experienceList.appendChild(item);
  });

  // Render Education list items
  educationList.innerHTML = '';
  profile.education.forEach(edu => {
    const item = document.createElement('div');
    item.className = 'nested-item';
    item.innerHTML = `
      <div class="nested-item-header">
        <span>${edu.degree} in ${edu.major}</span>
        <span class="job-badge">${edu.year}</span>
      </div>
      <div class="nested-item-sub">${edu.school}</div>
    `;
    educationList.appendChild(item);
  });
}

// Gather candidate details from UI inputs
function getCandidateDataFromForm() {
  return {
    name: candNameInput.value,
    email: candEmailInput.value,
    phone: candPhoneInput.value,
    summary: candSummaryInput.value,
    skills: candSkillsInput.value.split(',').map(s => s.trim()).filter(Boolean),
    experience: selectedProfile ? selectedProfile.experience : [],
    education: selectedProfile ? selectedProfile.education : []
  };
}

// Event Listeners setup
function setupEventListeners() {
  profileSelect.addEventListener('change', (e) => {
    const profile = candidateProfiles.find(p => p.id === e.target.value);
    if (profile) renderProfile(profile);
  });

  resumeFileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      fileNameBadge.textContent = e.target.files[0].name;
      fileNameBadge.classList.remove('hidden');
    } else {
      fileNameBadge.classList.add('hidden');
    }
  });

  searchBtn.addEventListener('click', handleJobSearch);
  clearLogsBtn.addEventListener('click', () => {
    terminalConsole.innerHTML = '';
    logSystemMessage('Terminal cleared.');
  });
}

// Search jobs flow
async function handleJobSearch() {
  const keyword = searchKeywordInput.value.trim();
  jobsTbody.innerHTML = `
    <tr>
      <td colspan="5" class="empty-state">Searching job listings via REST API...</td>
    </tr>
  `;

  const searchUrl = `/api/jobs?source=${selectedPortal}&keyword=${encodeURIComponent(keyword)}`;

  try {
    logSystemMessage(`Initiating GET request to search jobs on portal '${selectedPortal}'`);
    
    const response = await fetch(searchUrl);
    const result = await response.json();
    
    // Log details of GET API call to terminal
    if (result.trafficLogs && result.trafficLogs.length > 0) {
      result.trafficLogs.forEach(log => appendTrafficLog(log));
    }

    if (result.jobs && result.jobs.length > 0) {
      currentJobs = result.jobs;
      renderJobsTable(currentJobs);
      logSystemMessage(`Found ${currentJobs.length} job(s) on ${result.platform}.`);
    } else {
      jobsTbody.innerHTML = `
        <tr>
          <td colspan="5" class="empty-state">No matching job listings found on ${result.platform}. Try a different keyword.</td>
        </tr>
      `;
      logSystemMessage(`No job listings returned from search.`, 'warning');
    }
  } catch (err) {
    jobsTbody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-state">Error searching job listings. View logs for details.</td>
      </tr>
    `;
    logSystemMessage(`Search failed: ${err.message}`, 'error');
  }
}

// Render list of jobs in center panel
function renderJobsTable(jobs) {
  jobsTbody.innerHTML = '';
  jobs.forEach(job => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="job-title-cell">${job.title}</td>
      <td>${job.company}</td>
      <td>${job.location}</td>
      <td><span class="job-badge">${job.type}</span></td>
      <td>
        <button class="btn-apply" data-id="${job.id}">Apply API</button>
      </td>
    `;
    
    tr.querySelector('.btn-apply').addEventListener('click', (e) => {
      const jobId = e.target.dataset.id;
      triggerJobApplication(jobId);
    });
    
    jobsTbody.appendChild(tr);
  });
}

// Apply to job flow (HTTP POST with candidate data and resume attachment)
async function triggerJobApplication(jobId) {
  const job = currentJobs.find(j => j.id === jobId);
  if (!job) return;

  logSystemMessage(`Preparing candidates details submission payload for job: "${job.title}" (ID: ${jobId})`);
  
  const candidate = getCandidateDataFromForm();
  
  // Construct form data to support file uploads in POST
  const formData = new FormData();
  formData.append('source', selectedPortal);
  formData.append('jobId', jobId);
  formData.append('candidateData', JSON.stringify(candidate));
  
  if (resumeFileInput.files.length > 0) {
    formData.append('resume', resumeFileInput.files[0]);
  }

  try {
    const portalName = portals.find(p => p.id === selectedPortal).name;
    logSystemMessage(`Executing candidate apply POST API request to ${portalName}...`);
    
    const response = await fetch('/api/apply', {
      method: 'POST',
      body: formData
    });
    
    const result = await response.json();
    
    // Log POST API traffic details
    if (result.trafficLogs && result.trafficLogs.length > 0) {
      result.trafficLogs.forEach(log => appendTrafficLog(log));
    }

    if (result.success) {
      logSystemMessage(`Success! Automatically applied candidate to "${job.title}" on ${result.platform} using REST API only.`, 'success');
      alert(`Successfully submitted candidate application via API for "${job.title}" on ${result.platform}! Check the REST HTTP Traffic Monitor for details.`);
    } else {
      logSystemMessage(`Apply request failed on ${result.platform}.`, 'error');
    }
  } catch (err) {
    logSystemMessage(`Apply failed: ${err.message}`, 'error');
  }
}

// Format timestamp
function getTimestamp() {
  const now = new Date();
  return now.toTimeString().split(' ')[0];
}

// Append general log messages to terminal
function logSystemMessage(msg, type = 'info') {
  const log = document.createElement('div');
  log.className = `log-entry system-msg`;
  if (type === 'error') log.style.borderLeftColor = 'var(--accent-red)';
  if (type === 'success') log.style.borderLeftColor = 'var(--accent-green)';
  if (type === 'warning') log.style.borderLeftColor = 'var(--accent-orange)';
  
  log.innerHTML = `<span class="log-time">[${getTimestamp()}]</span> ${msg}`;
  terminalConsole.appendChild(log);
  terminalConsole.scrollTop = terminalConsole.scrollHeight;
}

// Print full request-response objects in developer console format
function appendTrafficLog(log) {
  const time = log.timestamp ? log.timestamp.split('T')[1].substring(0, 8) : getTimestamp();
  
  // 1. Request entry
  const reqDiv = document.createElement('div');
  reqDiv.className = 'log-entry traffic-req';
  
  const isPost = log.request.method === 'POST';
  const methodClass = isPost ? 'method-post' : 'method-get';
  const badgeClass = log.isSimulated ? 'traffic-simulated-badge' : 'traffic-live-badge';
  const badgeText = log.isSimulated ? 'SIMULATED API CALL' : 'LIVE API CALL';
  
  reqDiv.innerHTML = `
    <span class="log-time">[${time}]</span> <span class="traffic-headers">REQUEST &rarr;</span> <span class="${methodClass}">${log.request.method}</span> <span style="word-break: break-all; color: #a5d6ff;">${log.request.url}</span>
    <span class="${badgeClass}">${badgeText}</span>
    <div class="traffic-headers">Headers:</div>
    <div style="color: #8b949e; padding-left: 0.5rem; margin-bottom: 0.2rem;">${formatHeaders(log.request.headers)}</div>
    ${log.request.body ? `<div class="traffic-headers">Payload Body:</div><pre class="traffic-body">${escapeHTML(log.request.body)}</pre>` : ''}
  `;
  terminalConsole.appendChild(reqDiv);

  // 2. Response entry
  const resDiv = document.createElement('div');
  resDiv.className = 'log-entry traffic-res';
  
  const statusVal = log.response.status;
  const isSuccess = statusVal >= 200 && statusVal < 300;
  const statusClass = isSuccess ? 'success' : 'error';
  
  resDiv.innerHTML = `
    <span class="log-time">[${time}]</span> <span class="traffic-headers">RESPONSE &larr;</span> Status: <span class="status-code ${statusClass}">${statusVal}</span>
    ${log.response.body ? `<pre class="traffic-body" style="margin-top: 0.3rem;">${escapeHTML(log.response.body)}</pre>` : ''}
  `;
  terminalConsole.appendChild(resDiv);
  
  // Scroll to bottom
  terminalConsole.scrollTop = terminalConsole.scrollHeight;
}

// Convert headers object to readable string
function formatHeaders(headers) {
  return Object.entries(headers)
    .map(([key, val]) => `  <strong>${key}</strong>: ${val}`)
    .join('<br>');
}

// Escape HTML tags to prevent execution in pre tags
function escapeHTML(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
