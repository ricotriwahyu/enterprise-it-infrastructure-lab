# NusaIT — Office infrastructure lab

[Open the demo](https://ricotriwahyu.github.io/enterprise-it-infrastructure-lab/) · [Network diagram](docs/blueprint.md) · [Operator runbook](docs/runbook.md) · [VM test record](docs/evidence.md)

When the primary WAN fails, what still works? When Finance can't open an HR folder, should anyone change the permissions? NusaIT is a small office lab built around seven support incidents. The dashboard and field notes are in Indonesian.

[![NusaIT dashboard showing the primary and standby links, three servers and the incident queue](docs/dashboard.png)](https://ricotriwahyu.github.io/enterprise-it-infrastructure-lab/)

## Try an incident

Open **ISP utama terputus**. Check which link carries traffic, run **Jalankan diagnosis**, choose a repair and verify the route. **Unduh laporan** saves your decisions and verification notes as Markdown. Everything runs in the tab. To work offline, download the repo, extract it and open `index.html`.

The dashboard simulates the network. The Python drill below starts and stops a real loopback HTTP server, then restores a deleted test file in a temporary directory.

```sh
python lab.py drill
```

Use Python 3.11 or newer. Expect HTTP 200, a refused connection and HTTP 200 again on the same port. Open **Bukti uji** and import `results/evidence.json` to include those observations in the report. No credentials or network access are required.

## Build the virtual office

| System | Configuration | Acceptance check |
| --- | --- | --- |
| Network | [RouterOS edge](network/edge01.rsc), [upstream emulator](network/upstream.rsc), [switch ports](network/switch.csv) | Disconnect the primary link. Check the active route and packet loss from a client. |
| Windows Server | [Account plan](windows/Provision.ps1), [shares and policies](windows/Resources.ps1) | Verify 50 identities across five departments. Test Finance access to its own share and to HR. |
| Ubuntu | [Nginx portal](compose.yaml), [client checks](windows/Test-Client.ps1) | Confirm the portal responds from Finance and is blocked from Guest. |
| Monitoring | [Grafana and Prometheus](monitoring/compose.yaml), [LinkPulse targets](monitoring/services.json) | Stop the portal, compare TCP and HTTP results, then verify recovery before closing the ticket. |

The design uses seven VLANs and two links to a single upstream emulator. The [runbook](docs/runbook.md) covers setup, rollback and the handoff from [LinkPulse](https://github.com/ricotriwahyu/linkpulse-monitor) to [Deskflow](https://github.com/ricotriwahyu/deskflow-helpdesk). The VM checks are pending; the browser exercises and PowerShell preview do not validate a deployed domain or router.

## Run the checks

```sh
python -m unittest discover -s tests -v
python lab.py drill
python -m pip install playwright
python tests/browser.py
```

The browser test uses installed Google Chrome at desktop and mobile widths. [CI](https://github.com/ricotriwahyu/enterprise-it-infrastructure-lab/actions/workflows/lab.yml) also checks the portal container and the Windows account preview.
