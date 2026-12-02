"use client";

import { ArrowRight, Check } from "lucide-react";

export type JourneyStage =
  "agree" | "accept" | "fund" | "deliver" | "review" | "settle";

const stages: { id: JourneyStage; label: string; description: string }[] = [
  { id: "agree", label: "Agree", description: "Fix the scope and milestones." },
  {
    id: "accept",
    label: "Accept",
    description: "Both accept the same version.",
  },
  {
    id: "fund",
    label: "Fund",
    description: "Client funds the first milestone.",
  },
  {
    id: "deliver",
    label: "Deliver",
    description: "Freelancer submits the work.",
  },
  {
    id: "review",
    label: "Review",
    description: "Client approves or requests changes.",
  },
  { id: "settle", label: "Settle", description: "Release or mutual refund." },
];

function nextAction(role: string, stage: JourneyStage) {
  if (stage === "agree") {
    return role === "client"
      ? "Create a project with your freelancer's account ID, then write the agreement and publish a version."
      : "Share your account ID with the client. Once they publish an agreement, you can accept the same version.";
  }
  if (stage === "accept") {
    return role === "client"
      ? "Accept the published version yourself and ask the freelancer to accept that same version."
      : "Read the published agreement and accept that exact version. Your acceptance does not move tokens.";
  }
  if (stage === "fund") {
    return role === "client"
      ? "Connect your Testnet wallet, obtain valueless ABUSD, and fund the first milestone. The freelancer must approve the terms first."
      : "Connect your Testnet wallet and approve the frozen terms. The client then funds the milestone.";
  }
  if (stage === "deliver") {
    return role === "client"
      ? "Wait for delivery notes and links. You will review the latest submission before release."
      : "Submit versioned delivery notes and HTTPS links so the client can review them.";
  }
  if (stage === "review") {
    return role === "client"
      ? "Review the submission. Approval here does not release tokens; release is a separate wallet action."
      : "Your submission is with the client. If they request changes, submit a new version.";
  }
  return role === "client"
    ? "Sign the release from your wallet, or agree with the freelancer on a refund. Verify the result on chain."
    : "Confirm the release or refund result on chain. The backend verifies balances before reporting settlement.";
}

export function DashboardOverview({
  name,
  role,
  stage,
}: {
  name: string;
  role: string;
  stage: JourneyStage;
}) {
  const currentIndex = stages.findIndex((item) => item.id === stage);
  return (
    <section className="panel overview-card" aria-label="Why AccordBridge">
      <div className="section-heading">
        <div>
          <span className="eyebrow">WHY ACCORDBRIDGE</span>
          <h2 id="overview-title">
            Clear agreements. Funded milestones. One shared view.
          </h2>
        </div>
        <span className="badge warning">Testnet · valueless tokens</span>
      </div>
      <p>
        Freelancers and clients who already know each other use AccordBridge to
        freeze the agreed scope, keep every accepted version, fund a first
        milestone, submit and review work, and settle with an explicit wallet
        action. The chain holds the tokens; this workspace holds the agreement
        and delivery history.
      </p>
      <ol className="journey" aria-label="Project journey">
        {stages.map((item, index) => (
          <li
            key={item.id}
            className={
              index < currentIndex
                ? "done"
                : index === currentIndex
                  ? "current"
                  : "upcoming"
            }
          >
            <span className="journey-marker">
              {index < currentIndex ? <Check size={14} /> : index + 1}
            </span>
            <span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </span>
          </li>
        ))}
      </ol>
      <div className="overview-next">
        <div>
          <strong>
            {name}, your next step as the {role}
          </strong>
          <p>{nextAction(role, stage)}</p>
        </div>
        <ArrowRight size={18} aria-hidden="true" />
      </div>
      <p className="small">
        This is a development prototype. ABUSD has no monetary value, work
        approval in the app is not a contract-enforced condition, and no real
        money moves here. Check the live chain state before treating any step as
        settled.
      </p>
    </section>
  );
}
