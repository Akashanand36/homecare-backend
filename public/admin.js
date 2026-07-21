import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const app = initializeApp(window.PREMA_FIREBASE_CONFIG);
const auth = getAuth(app);

const loginView = document.querySelector("#loginView");
const dashboardView = document.querySelector("#dashboardView");
const loginForm = document.querySelector("#loginForm");
const loginError = document.querySelector("#loginError");

const bookingsContainer = document.querySelector("#bookings");
const customersContainer = document.querySelector("#customers");

const statusFilter = document.querySelector("#statusFilter");
const customerSearch = document.querySelector("#customerSearch");

const refreshButton = document.querySelector("#refreshButton");
const refreshCustomersButton = document.querySelector(
  "#refreshCustomersButton"
);

const offerForm = document.querySelector("#offerForm");
const offerMessage = document.querySelector("#offerMessage");

let allCustomers = [];

async function api(path, options = {}) {
  if (!auth.currentUser) {
    throw new Error("Admin login is required");
  }

  const token = await auth.currentUser.getIdToken();

  const response = await fetch(path, {
    ...options,

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : {};

  if (!response.ok) {
    throw new Error(
      data.message || `Request failed with status ${response.status}`
    );
  }

  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function statusLabel(value) {
  return String(value || "").replaceAll("_", " ");
}

function formatDate(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

function isNewCustomer(registeredAt) {
  if (!registeredAt) {
    return false;
  }

  const registeredTime = new Date(registeredAt).getTime();

  if (Number.isNaN(registeredTime)) {
    return false;
  }

  const sevenDays = 7 * 24 * 60 * 60 * 1000;

  return Date.now() - registeredTime <= sevenDays;
}

/* =========================================================
   BOOKINGS
========================================================= */

async function loadBookings() {
  bookingsContainer.innerHTML = "<p>Loading bookings...</p>";

  const suffix = statusFilter.value
    ? `?status=${encodeURIComponent(statusFilter.value)}`
    : "";

  const response = await api(`/api/admin/bookings${suffix}`);
  const bookings = response.bookings || [];

  document.querySelector("#totalCount").textContent =
    bookings.length;

  document.querySelector("#pendingCount").textContent =
    bookings.filter(
      (booking) => booking.status === "pending_approval"
    ).length;

  document.querySelector("#approvedCount").textContent =
    bookings.filter((booking) =>
      [
        "approved",
        "staff_assigned",
        "on_the_way",
        "in_progress",
      ].includes(booking.status)
    ).length;

  document.querySelector("#completedCount").textContent =
    bookings.filter(
      (booking) => booking.status === "completed"
    ).length;

  if (!bookings.length) {
    bookingsContainer.innerHTML =
      "<p>No bookings found.</p>";

    return;
  }

  bookingsContainer.innerHTML = bookings
    .map(
      (booking) => `
        <article
          class="booking-card"
          data-id="${escapeHtml(booking._id)}"
        >
          <div class="head">
            <div>
              <h3>
                ${escapeHtml(
                  booking.serviceSnapshot?.nameEn ||
                    "Service"
                )}
              </h3>

              <div>
                ${escapeHtml(booking.patientName)}
                ·
                ${escapeHtml(booking.phone)}
              </div>
            </div>

            <span class="status">
              ${escapeHtml(statusLabel(booking.status))}
            </span>
          </div>

          <div class="meta">
            <div>
              <small>Appointment</small>

              <strong>
                ${formatDate(booking.appointmentAt)}
              </strong>
            </div>

            <div>
              <small>Provider</small>

              <strong>
                ${escapeHtml(
                  booking.providerType || "Not selected"
                )}
              </strong>
            </div>

            <div>
              <small>Payment</small>

              <strong>
                ${
                  booking.paymentStatus === "paid"
                    ? "₹100 paid"
                    : escapeHtml(
                        booking.paymentStatus ||
                          "pending"
                      )
                }
              </strong>
            </div>

            <div>
              <small>Email</small>

              <strong>
                ${escapeHtml(
                  booking.userEmail || "No email"
                )}
              </strong>
            </div>

            <div>
              <small>Address</small>

              <strong>
                ${escapeHtml(
                  booking.address || "Not added"
                )}
              </strong>
            </div>

            <div>
              <small>Booking ID</small>

              <strong>
                ${escapeHtml(booking._id)}
              </strong>
            </div>
          </div>

          <div class="actions">
            ${
              booking.status === "pending_approval"
                ? `
                  <button
                    class="small"
                    data-action="approved"
                  >
                    Approve
                  </button>
                `
                : ""
            }

            ${
              ![
                "completed",
                "rejected",
                "cancelled",
                "refunded",
              ].includes(booking.status)
                ? `
                  <button
                    class="small"
                    data-action="completed"
                  >
                    Complete
                  </button>
                `
                : ""
            }

            ${
              ![
                "rejected",
                "completed",
                "refunded",
              ].includes(booking.status)
                ? `
                  <button
                    class="small danger"
                    data-action="rejected"
                  >
                    Reject
                  </button>
                `
                : ""
            }

            ${
              booking.reportPath
                ? `
                  <button
                    class="small secondary"
                    data-report="true"
                  >
                    Open Report
                  </button>
                `
                : ""
            }

            ${
              booking.location?.latitude &&
              booking.location?.longitude
                ? `
                  <a
                    target="_blank"
                    rel="noopener"
                    href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${booking.location.latitude},${booking.location.longitude}`
                    )}"
                  >
                    <button
                      class="small secondary"
                      type="button"
                    >
                      Map
                    </button>
                  </a>
                `
                : ""
            }
          </div>
        </article>
      `
    )
    .join("");
}

bookingsContainer.addEventListener(
  "click",
  async (event) => {
    const card = event.target.closest(".booking-card");

    if (!card) {
      return;
    }

    const actionButton = event.target.closest(
      "button[data-action]"
    );

    const reportButton = event.target.closest(
      "button[data-report]"
    );

    if (actionButton) {
      const status = actionButton.dataset.action;

      const note =
        window.prompt(
          `Optional note for ${status}:`,
          ""
        ) || "";

      try {
        actionButton.disabled = true;

        await api(
          `/api/admin/bookings/${card.dataset.id}/status`,
          {
            method: "PATCH",

            body: JSON.stringify({
              status,
              note,
            }),
          }
        );

        await loadBookings();
      } catch (error) {
        alert(error.message);
        actionButton.disabled = false;
      }
    }

    if (reportButton) {
      try {
        reportButton.disabled = true;

        const data = await api(
          `/api/uploads/report/${card.dataset.id}`
        );

        window.open(
          data.url,
          "_blank",
          "noopener"
        );
      } catch (error) {
        alert(error.message);
      } finally {
        reportButton.disabled = false;
      }
    }
  }
);

/* =========================================================
   CUSTOMERS
========================================================= */

function renderCustomers() {
  const query = customerSearch.value
    .trim()
    .toLowerCase();

  const filteredCustomers = allCustomers.filter(
    (customer) => {
      if (!query) {
        return true;
      }

      const searchableText = [
        customer.name,
        customer.email,
        customer.phone,
        customer.uid,
      ]
        .join(" ")
        .toLowerCase();

      return searchableText.includes(query);
    }
  );

  if (!filteredCustomers.length) {
    customersContainer.innerHTML =
      "<p>No matching customers found.</p>";

    return;
  }

  customersContainer.innerHTML = filteredCustomers
    .map((customer) => {
      const newBadge = isNewCustomer(
        customer.registeredAt
      )
        ? `
          <span class="status new-customer">
            New
          </span>
        `
        : "";

      const accountBadge = customer.disabled
        ? `
          <span class="status disabled-customer">
            Disabled
          </span>
        `
        : `
          <span class="status">
            Active
          </span>
        `;

      return `
        <article class="booking-card customer-card">
          <div class="head">
            <div>
              <h3>
                ${escapeHtml(
                  customer.name || "Customer"
                )}
              </h3>

              <div>
                ${escapeHtml(
                  customer.email || "No email"
                )}
              </div>
            </div>

            <div class="customer-badges">
              ${newBadge}
              ${accountBadge}
            </div>
          </div>

          <div class="meta">
            <div>
              <small>Phone</small>

              <strong>
                ${escapeHtml(
                  customer.phone || "Not added"
                )}
              </strong>
            </div>

            <div>
              <small>Registered</small>

              <strong>
                ${formatDate(customer.registeredAt)}
              </strong>
            </div>

            <div>
              <small>Last login</small>

              <strong>
                ${formatDate(customer.lastLoginAt)}
              </strong>
            </div>

            <div>
              <small>Email verified</small>

              <strong>
                ${
                  customer.emailVerified
                    ? "Yes"
                    : "No"
                }
              </strong>
            </div>

            <div>
              <small>Language</small>

              <strong>
                ${
                  customer.language === "ta"
                    ? "Tamil"
                    : "English"
                }
              </strong>
            </div>

            <div>
              <small>Firebase UID</small>

              <strong class="uid-text">
                ${escapeHtml(customer.uid)}
              </strong>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadCustomers() {
  customersContainer.innerHTML =
    "<p>Loading customers...</p>";

  const response = await api("/api/admin/users");

  allCustomers = response.users || [];

  document.querySelector("#customerCount").textContent =
    allCustomers.length;

  document.querySelector(
    "#newCustomerCount"
  ).textContent = allCustomers.filter((customer) =>
    isNewCustomer(customer.registeredAt)
  ).length;

  renderCustomers();
}

/* =========================================================
   REFRESH DASHBOARD
========================================================= */

async function refreshDashboard() {
  refreshButton.disabled = true;
  refreshCustomersButton.disabled = true;

  try {
    await Promise.all([
      loadBookings(),
      loadCustomers(),
    ]);
  } finally {
    refreshButton.disabled = false;
    refreshCustomersButton.disabled = false;
  }
}

/* =========================================================
   ADMIN LOGIN
========================================================= */

loginForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    loginError.textContent = "";

    const submitButton = loginForm.querySelector(
      'button[type="submit"]'
    );

    try {
      submitButton.disabled = true;

      await signInWithEmailAndPassword(
        auth,
        document
          .querySelector("#email")
          .value.trim(),

        document.querySelector("#password").value
      );
    } catch (error) {
      loginError.textContent = error.message;
    } finally {
      submitButton.disabled = false;
    }
  }
);

document
  .querySelector("#logoutButton")
  .addEventListener("click", () => {
    signOut(auth);
  });

refreshButton.addEventListener("click", () => {
  refreshDashboard().catch((error) => {
    alert(error.message);
  });
});

refreshCustomersButton.addEventListener(
  "click",
  () => {
    loadCustomers().catch((error) => {
      alert(error.message);
    });
  }
);

statusFilter.addEventListener("change", () => {
  loadBookings().catch((error) => {
    alert(error.message);
  });
});

customerSearch.addEventListener(
  "input",
  renderCustomers
);

/* =========================================================
   OFFERS
========================================================= */

offerForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    offerMessage.textContent = "";

    const submitButton = offerForm.querySelector(
      'button[type="submit"]'
    );

    const formData = new FormData(offerForm);
    const payload = Object.fromEntries(
      formData.entries()
    );

    payload.startsAt = new Date(
      payload.startsAt
    ).toISOString();

    payload.expiresAt = new Date(
      payload.expiresAt
    ).toISOString();

    try {
      submitButton.disabled = true;

      await api("/api/admin/offers", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      offerMessage.textContent =
        "Offer published successfully.";

      offerForm.reset();
    } catch (error) {
      offerMessage.textContent = error.message;
    } finally {
      submitButton.disabled = false;
    }
  }
);

/* =========================================================
   AUTH STATE
========================================================= */

onAuthStateChanged(auth, async (user) => {
  loginView.hidden = Boolean(user);
  dashboardView.hidden = !user;

  if (!user) {
    allCustomers = [];

    bookingsContainer.innerHTML = "";
    customersContainer.innerHTML = "";

    return;
  }

  document.querySelector(
    "#adminEmail"
  ).textContent = user.email || "";

  try {
    await refreshDashboard();
  } catch (error) {
    alert(error.message);

    await signOut(auth);
  }
});