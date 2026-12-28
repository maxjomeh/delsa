# Offline APU bookstore review

Import apu-bookstore.json from file in n8n. Leave it inactive and choose Execute Workflow. Review summary should show two sources, five synthetic records for review and zero changes. The counts are fixed examples. No matching or external request runs.

The Synthetic bookstore node emits exactly one bookstore-demo-v1 item with industry bookstore, platform digify, ordered sources qoqnoos and gostaresh, and readOnly true. The Read-only APU fixture returns the same fixture identifier, readOnly true, status review, changes 0 and a plan containing 3 and 2 records respectively. A different input or failed response stops execution. To check this manually in a copy, set readOnly to false in the input node and execute again.

Run node tests/apu-n8n.test.mjs from the repository root to validate the connections, exercise the embedded JavaScript locally and check the sample with the existing APU setup validator.

For a future scheduled version, n8n would request a read-only plan from an authenticated private APU service. APU would own authorization, browser state and matching. Hosting and the service address are undecided. This fixture defines only the offline example.
