#!/usr/bin/env bash
# Run once as a project administrator. Names are dedicated to CallCheck.
set -euo pipefail

project=alibi-noir-saurabh
number=543269756387
region=asia-south1
service=callcheck
pool=callcheck-actions
account="callcheck-deploy@${project}.iam.gserviceaccount.com"
repository_id=1484409138
owner_id=97166969
repo=saurabhburnwal/callcheck

cloud() { gcloud "$@" --project="$project" --quiet; }

actual_number=$(cloud projects describe "$project" --format='value(projectNumber)')
[[ "$actual_number" == "$number" ]] || { echo "Unexpected project number" >&2; exit 1; }
# Discover the service's actual runtime identity before granting actAs.
runtime=$(cloud run services describe "$service" --region="$region" --format='value(spec.template.spec.serviceAccountName)')
runtime=${runtime:-"$number-compute@developer.gserviceaccount.com"}

cloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com artifactregistry.googleapis.com

if ! cloud artifacts repositories describe callcheck --location="$region" >/dev/null; then
  cloud artifacts repositories create callcheck --repository-format=docker --location="$region"
fi
if ! cloud iam service-accounts describe "$account" >/dev/null; then
  cloud iam service-accounts create callcheck-deploy --display-name='CallCheck GitHub deployment'
fi
if ! cloud iam workload-identity-pools describe "$pool" --location=global >/dev/null; then
  cloud iam workload-identity-pools create "$pool" --location=global --display-name='CallCheck GitHub Actions'
fi

# Numeric IDs bind trust to the original repository and owner even if their names are reused.
condition="assertion.repository_id=='$repository_id' && assertion.repository_owner_id=='$owner_id'"
condition+=" && assertion.ref=='refs/heads/main' && assertion.workflow_ref=='$repo/.github/workflows/deploy.yml@refs/heads/main'"
condition+=" && assertion.event_name in ['push','workflow_dispatch']"
provider_args=(github --location=global --workload-identity-pool="$pool"
  --issuer-uri=https://token.actions.githubusercontent.com
  --attribute-mapping=google.subject=assertion.sub,attribute.repository_id=assertion.repository_id
  --attribute-condition="$condition")
if cloud iam workload-identity-pools providers describe github --location=global --workload-identity-pool="$pool" >/dev/null; then
  cloud iam workload-identity-pools providers update-oidc "${provider_args[@]}"
else
  cloud iam workload-identity-pools providers create-oidc "${provider_args[@]}"
fi

principal="principalSet://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$pool/attribute.repository_id/$repository_id"
cloud iam service-accounts add-iam-policy-binding "$account" --role=roles/iam.workloadIdentityUser --member="$principal" >/dev/null
cloud artifacts repositories add-iam-policy-binding callcheck --location="$region" \
  --role=roles/artifactregistry.writer --member="serviceAccount:$account" >/dev/null
cloud iam service-accounts add-iam-policy-binding "$runtime" \
  --role=roles/iam.serviceAccountUser --member="serviceAccount:$account" >/dev/null
cloud run services add-iam-policy-binding "$service" --region="$region" \
  --role=roles/run.developer --member="serviceAccount:$account" >/dev/null

echo "Cloud setup complete. Push to main or run Deploy CallCheck from GitHub Actions."
