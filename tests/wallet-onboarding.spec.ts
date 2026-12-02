import { expect, test, type Page } from "@playwright/test";

const projectId = "wallet-onboarding-project";
const clientAddress = "GCLIENT" + "A".repeat(49);
const freelancerAddress = "GFREELANCER" + "B".repeat(45);

const project = {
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
        title: "Synthetic wallet agreement",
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
      acceptances: [
        {
          userId: "client-1",
          role: "client",
          acceptedAt: "2026-12-02T09:00:00Z",
        },
      ],
    },
  ],
  draft: null,
};

async function mockWorkspace(
  page: Page,
  options: {
    walletAddress: string | null;
    clientWallet: string | null;
    freelancerWallet: string | null;
  },
) {
  const status = {
    approvedSubmissionId: null,
    clientWallet: options.clientWallet,
    freelancerWallet: options.freelancerWallet,
    escrow: null,
    intents: [],
  };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") {
      await route.fulfill({
        json: {
          user: {
            id: "client-1",
            name: "Client",
            email: "client@example.test",
          },
        },
      });
    } else if (url.pathname === "/api/projects") {
      await route.fulfill({ json: { projects: [] } });
    } else if (url.pathname === `/api/projects/${projectId}`) {
      await route.fulfill({ json: project });
    } else if (url.pathname === `/api/projects/${projectId}/work`) {
      await route.fulfill({ json: { canAct: true, submissions: [] } });
    } else if (url.pathname === "/api/testnet/wallet") {
      await route.fulfill({
        json: { enabled: true, address: options.walletAddress },
      });
    } else if (url.pathname === `/api/testnet/projects/${projectId}`) {
      await route.fulfill({ json: status });
    } else {
      await route.fulfill({
        status: 404,
        json: { message: "No fixture route" },
      });
    }
  });
  await page.goto(`/?project=${projectId}`);
}

test("unlinked wallets show a next-step guide and two unlinked cards", async ({
  page,
}) => {
  await mockWorkspace(page, {
    walletAddress: null,
    clientWallet: null,
    freelancerWallet: null,
  });

  const escrow = page.getByRole("region", { name: "Stellar testnet escrow" });
  await expect(escrow.getByText("Next step for you")).toBeVisible();
  await expect(escrow.getByText("Install or unlock Freighter")).toBeVisible();
  await expect(escrow.getByText("Select Stellar Testnet")).toBeVisible();
  await expect(escrow.getByText("Connect & verify this wallet")).toBeVisible();
  await expect(escrow.getByText("Get test XLM")).toBeVisible();
  await expect(
    escrow.getByText("Client and freelancer need distinct Testnet wallets."),
  ).toBeVisible();
  await expect(
    escrow.getByRole("button", { name: "Connect & verify Freighter" }),
  ).toBeVisible();

  const cards = escrow.locator(".wallet-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Client wallet");
  await expect(cards.nth(0)).toContainText("NOT LINKED");
  await expect(cards.nth(1)).toContainText("Freelancer wallet");
  await expect(cards.nth(1)).toContainText("NOT LINKED");
});

test("linked wallets show verified state and actionable error guidance", async ({
  page,
}) => {
  await mockWorkspace(page, {
    walletAddress: clientAddress,
    clientWallet: clientAddress,
    freelancerWallet: freelancerAddress,
  });

  const escrow = page.getByRole("region", { name: "Stellar testnet escrow" });
  await expect(escrow.getByText("Next step for you")).toHaveCount(0);
  const cards = escrow.locator(".wallet-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("VERIFIED");
  await expect(cards.nth(0)).toContainText(clientAddress);
  await expect(cards.nth(1)).toContainText("VERIFIED");
  await expect(cards.nth(1)).toContainText(freelancerAddress);
  await expect(escrow.getByText("Testnet · your wallet")).toBeVisible();
  await expect(escrow.getByText("Testnet · other participant")).toBeVisible();
  await expect(
    escrow.getByText("If the extension is missing, access is denied", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    escrow.getByText("wrong network", { exact: false }),
  ).toBeVisible();
  await expect(escrow.getByText("signing is", { exact: false })).toBeVisible();
  await expect(
    escrow.getByRole("button", { name: "Connect & verify Freighter" }),
  ).toHaveCount(0);
});
