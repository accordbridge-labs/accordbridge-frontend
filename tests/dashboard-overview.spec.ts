import { expect, test, type Page } from "@playwright/test";

const projectId = "overview-project";

function projectFixture(acceptedByClient: boolean) {
  return {
    id: projectId,
    currentVersion: 1,
    fundingStarted: false,
    role: "client",
    client: { id: "client-1", name: "Client" },
    freelancer: { id: "freelancer-1", name: "Freelancer" },
    versions: [
      {
        version: 1,
        publishedBy: "client-1",
        publishedAt: "2026-12-02T09:00:00Z",
        agreement: {
          title: "Overview fixture agreement",
          description: "Browser fixture only",
          exclusions: "Real transfers",
          revisions: 1,
          reviewDays: 7,
          milestones: [
            {
              name: "Design",
              amount: "20",
              scope: "Fictional work",
              criteria: "Fictional criteria",
              dueDate: "2026-12-20",
            },
          ],
        },
        acceptances: acceptedByClient
          ? [
              {
                userId: "client-1",
                role: "client",
                acceptedAt: "2026-12-02T10:00:00Z",
              },
            ]
          : [],
      },
    ],
    draft: null,
  };
}

async function mockWorkspace(page: Page, withProject: boolean) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") {
      await route.fulfill({
        json: {
          user: { id: "client-1", name: "Ada", email: "ada@example.test" },
        },
      });
    } else if (url.pathname === "/api/projects") {
      await route.fulfill({
        json: {
          projects: withProject
            ? [
                {
                  id: projectId,
                  currentVersion: 1,
                  title: "Overview fixture agreement",
                  draftTitle: null,
                  role: "client",
                  clientName: "Client",
                  freelancerName: "Freelancer",
                },
              ]
            : [],
        },
      });
    } else if (url.pathname === `/api/projects/${projectId}`) {
      await route.fulfill({ json: projectFixture(false) });
    } else if (url.pathname === `/api/projects/${projectId}/work`) {
      await route.fulfill({ json: { canAct: false, submissions: [] } });
    } else if (url.pathname === "/api/testnet/wallet") {
      await route.fulfill({ json: { enabled: false, address: null } });
    } else if (url.pathname === `/api/testnet/projects/${projectId}`) {
      await route.fulfill({
        json: {
          approvedSubmissionId: null,
          clientWallet: null,
          freelancerWallet: null,
          escrow: null,
          intents: [],
        },
      });
    } else {
      await route.fulfill({
        status: 404,
        json: { message: "No fixture route" },
      });
    }
  });
  await page.goto(withProject ? `/?project=${projectId}` : "/");
}

test("the dashboard explains the goal and the first step for a client", async ({
  page,
}) => {
  await mockWorkspace(page, false);
  const overview = page.locator(".overview-card");
  await expect(
    overview.getByRole("heading", {
      name: "Clear agreements. Funded milestones. One shared view.",
    }),
  ).toBeVisible();
  await expect(
    overview.getByText("Freelancers and clients who already know each other", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(overview.locator(".journey li")).toHaveCount(6);
  await expect(overview.locator(".journey li.current")).toContainText("Agree");
  await expect(
    overview.getByText("Ada, your next step as the client"),
  ).toBeVisible();
  await expect(
    overview.getByText("Create a project with your freelancer's account ID", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    overview.getByText("ABUSD has no monetary value", { exact: false }),
  ).toBeVisible();
});

test("a published agreement moves the journey to the accept stage", async ({
  page,
}) => {
  await mockWorkspace(page, true);
  const overview = page.locator(".overview-card");
  await expect(overview.locator(".journey li.current")).toContainText("Accept");
  await expect(
    overview.getByText("Accept the published version yourself", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(overview.locator(".journey li.done")).toHaveCount(1);
});
