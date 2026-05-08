const API_BASE = 'http://localhost:5000/api';
let token = localStorage.getItem('superAdminToken');

if (token) {
  document.getElementById('orgSection').classList.remove('hidden');
  loadOrganizations();
}

async function login() {
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;

  const response = await fetch(`${API_BASE}/super-admin/login`, {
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
  localStorage.setItem('superAdminToken', token);
  document.getElementById('loginMessage').innerText = 'Login successful';
  document.getElementById('orgSection').classList.remove('hidden');
  loadOrganizations();
}

async function createOrganization() {
  const name = document.getElementById('orgName').value;
  const slug = document.getElementById('orgSlug').value;

  const response = await fetch(`${API_BASE}/super-admin/organizations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ name, slug })
  });

  const data = await response.json();
  document.getElementById('orgMessage').innerText = data.message;

  if (response.ok) {
    document.getElementById('orgName').value = '';
    document.getElementById('orgSlug').value = '';
    loadOrganizations();
  }
}

async function loadOrganizations() {
  const response = await fetch(`${API_BASE}/super-admin/organizations`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const data = await response.json();
  const orgList = document.getElementById('orgList');
  orgList.innerHTML = '';

  data.organizations.forEach((org) => {
    const div = document.createElement('div');
    div.className = 'item';
    div.innerHTML = `
      <strong>${org.name}</strong><br />
      Slug: <code>${org.slug}</code><br />
      Users: ${org.user_count} | Flags: ${org.flag_count}
    `;
    orgList.appendChild(div);
  });
}
