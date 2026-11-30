# Real recorded data used by REAL DATASET mode

Numenta Anomaly Benchmark (NAB), public repository https://github.com/numenta/NAB
(AGPL-3.0). Files are unmodified copies from `data/realAWSCloudwatch/` plus
`labels/combined_windows.json` (the benchmark's human-labelled anomaly windows).

- `ec2_cpu_utilization_*.csv`: real AWS CloudWatch EC2 CPU utilization (%), 5-minute samples.
- `ec2_network_in_*.csv`: real AWS CloudWatch EC2 NetworkIn (bytes per 5 minutes).

Not in the dataset (shown as "not in dataset" in the console): memory, latency,
packet loss, outbound traffic.

Scaling: network-in keeps its real shape; the console scales each series linearly so its recorded peak is 600 Mbps (raw values are about 0.1 Mbps). CPU is unscaled.
