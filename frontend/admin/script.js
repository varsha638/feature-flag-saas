const API_BASE = 'http://localhost:5000/api';
let token = localStorage.getItem('adminToken');
let organization = JSON.parse(localStorage.getItem('adminOrg') || 'null');

if (token) {
  showFlagSection();
  loadFlags();
}

function showFlagSection() {
  document.getElementById('flagSection').classList.remove('hidden');
  if (organization) {
    document.getElementById('orgInfo').innerText = `Logged in organization: ${organization.name} (${organization.slug})`;
  }
}

async function signup() {
  const name = document.getElementById('signupName').value;
  const email = document.getElementById('signupEmail').value;
  const password = document.getElementById('signupPassword').value;
  const organizationSlug = document.getElementById('signupOrgSlug').value;

  const response = await fetch(`${API_BASE}/admin/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, organizationSlug })
  });

  const data = await response.json();
  document.getElementById('signupMessage').innerText = data.message;
}

async function login() {
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  const response = await fetch(`${API_BASE}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });

  const data = await response.json();

  if (!response.ok) {
    document.getElementById('loginMessage').innerText = data.message;
    return;
  }

  token = data.token;
  organization = data.organization;
  localStorage.setItem('adminToken', token);
  localStorage.setItem('adminOrg', JSON.stringify(organization));

  document.getElementById('loginMessage').innerText = 'Login successful';
  showFlagSection();
  loadFlags();
}

async function createFlag() {
  const featureKey = document.getElementById('featureKey').value;
  const isEnabled = document.getElementById('isEnabled').checked;

  const response = await fetch(`${API_BASE}/admin/feature-flags`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ featureKey, isEnabled })
  });

  const data = await response.json();
  document.getElementById('flagMessage').innerText = data.message;

  if (response.ok) {
    document.getElementById('featureKey').value = '';
    document.getElementById('isEnabled').checked = false;
    loadFlags();
  }
}

async function loadFlags() {
  const response = await fetch(`${API_BASE}/admin/feature-flags`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const data = await response.json();
  const flagList = document.getElementById('flagList');
  flagList.innerHTML = '';

  data.flags.forEach((flag) => {
    const div = document.createElement('div');
    div.className = 'item';
    div.innerHTML = `
      <input value="${flag.feature_key}" id="key-${flag.id}" />
      <label>
        <input type="checkbox" id="enabled-${flag.id}" ${flag.is_enabled ? 'checked' : ''} /> Enabled
      </label>
      <button onclick="updateFlag(${flag.id})">Update</button>
      <button class="danger" onclick="deleteFlag(${flag.id})">Delete</button>
    `;
    flagList.appendChild(div);
  });
}

async function updateFlag(id) {
  const featureKey = document.getElementById(`key-${id}`).value;
  const isEnabled = document.getElementById(`enabled-${id}`).checked;

  const response = await fetch(`${API_BASE}/admin/feature-flags/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ featureKey, isEnabled })
  });

  const data = await response.json();
  alert(data.message);
  loadFlags();
}

async function deleteFlag(id) {
  const confirmDelete = confirm('Delete this feature flag?');
  if (!confirmDelete) return;

  const response = await fetch(`${API_BASE}/admin/feature-flags/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  const data = await response.json();
  alert(data.message);
  loadFlags();
}
