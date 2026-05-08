const API_BASE = 'http://localhost:5000/api';

const savedOrgSlug = localStorage.getItem('endUserOrgSlug');
if (savedOrgSlug) {
  document.getElementById('organizationSlug').value = savedOrgSlug;
  document.getElementById('checkOrgSlug').value = savedOrgSlug;
}

async function registerUser() {
  const name = document.getElementById('name').value;
  const email = document.getElementById('email').value;
  const organizationSlug = document.getElementById('organizationSlug').value;

  const response = await fetch(`${API_BASE}/user/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, organizationSlug })
  });

  const data = await response.json();
  document.getElementById('registerMessage').innerText = data.message;

  if (response.ok) {
    localStorage.setItem('endUserOrgSlug', organizationSlug);
    document.getElementById('checkOrgSlug').value = organizationSlug;
  }
}

async function checkFeature() {
  const organizationSlug = document.getElementById('checkOrgSlug').value;
  const featureKey = document.getElementById('featureKey').value;

  const url = `${API_BASE}/user/check-feature?organizationSlug=${encodeURIComponent(organizationSlug)}&featureKey=${encodeURIComponent(featureKey)}`;
  const response = await fetch(url);
  const data = await response.json();

  const result = document.getElementById('result');
  result.className = `result ${data.enabled ? 'enabled' : 'disabled'}`;
  result.innerHTML = `
    Organization: <code>${data.organization || organizationSlug}</code><br />
    Feature: <code>${data.featureKey || featureKey}</code><br />
    Status: ${data.enabled ? 'ENABLED ✅' : 'DISABLED ❌'}<br />
    Message: ${data.message}
  `;
}
