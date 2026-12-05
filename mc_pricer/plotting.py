"""Matplotlib backend setup and chart generation for Monte Carlo option results."""

import math
import os
import sys

import numpy as np

from .engine import simulate_paths


def _prepare_matplotlib(show: bool):
    """
    Choose a safe backend. With no display (cron, servers, SSH) or show=False we use the file-only
    'Agg' backend, so charts are saved but no window opens and nothing blocks.
    Returns (pyplot, can_show_windows).
    """
    import matplotlib

    headless = (
        sys.platform.startswith("linux")
        and not os.environ.get("DISPLAY")
        and not os.environ.get("WAYLAND_DISPLAY")
    )
    if (headless or not show) and not os.environ.get("MPLBACKEND"):
        matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    file_only = {"agg", "pdf", "svg", "ps", "cairo", "template", "pgf"}
    return plt, show and plt.get_backend().lower() not in file_only


def _safe_name(value) -> str:
    return "".join(c if c.isalnum() or c in "._-" else "_" for c in str(value))


def plot_results(ctx, results, pairs=2500, seed=42, output_dir="plots", show=True):
    """
    Draw and save the charts for one symbol. Returns the list of PNG files written.

    Figure 1  <SYMBOL>_simulation.png: volatility used by strike | sample risk-neutral paths |
              terminal-price histogram with the theoretical lognormal density overlaid.
    Figure 2+ <SYMBOL>_<expiry>_results.png (one per expiry): prices by strike (MC European with CI,
              Black-Scholes, MC American, market quotes), delta, gamma, vega, theta (MC vs
              Black-Scholes), and Asian / barrier prices.
    """
    if not results:
        raise ValueError("At least one expiry result is required to plot.")
    if not isinstance(pairs, (int, np.integer)) or pairs < 4:
        raise ValueError("Plot simulation requires at least four antithetic pairs.")
    if not output_dir:
        raise ValueError("Plot output directory cannot be empty.")
    os.makedirs(output_dir, exist_ok=True)
    plt, can_show = _prepare_matplotlib(show)
    saved, sym = [], _safe_name(ctx["symbol"])

    try:
        first = results[0]["meta"]
        sigma, r, T, S0, q = first["sigma_atm"], first["r"], first["T"], ctx["spot"], ctx["q"]
        paths = simulate_paths(S0, r, q, sigma, T, first["steps"], min(int(pairs), 2500), seed)
        days_axis = np.linspace(0, T * 365, first["steps"] + 1)

        fig, axes = plt.subplots(1, 3, figsize=(18, 5.5))
        for res in results:
            rows = res["rows"]
            axes[0].plot(
                [x["strike"] for x in rows],
                [x["iv"] * 100 for x in rows],
                marker="o",
                label=f"{res['meta']['days']}d",
            )
        axes[0].axvline(S0, color="grey", linestyle="--", label="Spot")
        axes[0].set(
            title=f"{ctx['symbol']}: volatility used by strike",
            xlabel="Strike",
            ylabel="Volatility (%)",
        )
        axes[0].legend()
        axes[0].grid(True)

        shown = min(paths.shape[1], 30)
        for i in range(shown):
            axes[1].plot(days_axis, paths[:, i], linewidth=0.8, alpha=0.6)
        axes[1].axhline(S0, color="black", linestyle="--", linewidth=1, label="Initial spot")
        axes[1].set(
            title=f"Sample simulated paths ({shown} of {paths.shape[1]:,}), {first['days']}d",
            xlabel="Days",
            ylabel=f"Price ({ctx['currency']})",
        )
        axes[1].legend()
        axes[1].grid(True)

        terminal = paths[-1]
        axes[2].hist(
            terminal,
            bins="auto",
            density=True,
            alpha=0.7,
            edgecolor="white",
            label="Simulated",
        )
        grid = np.linspace(max(float(terminal.min()), 1e-9), float(terminal.max()), 400)
        mu, s = math.log(S0) + (r - q - 0.5 * sigma**2) * T, sigma * math.sqrt(T)
        axes[2].plot(
            grid,
            np.exp(-((np.log(grid) - mu) ** 2) / (2 * s * s)) / (grid * s * math.sqrt(2 * math.pi)),
            color="tab:red",
            linewidth=2,
            label="Lognormal theory",
        )
        axes[2].axvline(S0, color="black", linestyle="--", label="Initial spot")
        forward = S0 * math.exp((r - q) * T)
        axes[2].axvline(
            forward,
            color="tab:green",
            linestyle="-.",
            label=f"Risk-neutral mean {forward:,.2f}",
        )
        axes[2].set(
            title=f"Terminal price distribution ({first['days']}d)",
            xlabel=f"Price at expiry ({ctx['currency']})",
            ylabel="Density",
        )
        axes[2].legend()
        axes[2].grid(True)
        fig.tight_layout()
        path = os.path.join(output_dir, f"{sym}_simulation.png")
        fig.savefig(path, dpi=160, bbox_inches="tight")
        saved.append(path)

        for result in results:
            rows, meta = result["rows"], result["meta"]
            if not rows:
                continue
            strikes = [x["strike"] for x in rows]
            fig, ax = plt.subplots(2, 3, figsize=(16, 9))
            ax = ax.ravel()
            ax[0].errorbar(
                strikes,
                [x["mc_euro"] for x in rows],
                yerr=[x["mc_euro_ci95"] for x in rows],
                marker="o",
                capsize=3,
                label="Monte Carlo European (95% CI)",
            )
            ax[0].plot(
                strikes,
                [x["bs_euro"] for x in rows],
                marker="s",
                label="Black-Scholes European",
            )
            ax[0].plot(
                strikes,
                [x["mc_american"] for x in rows],
                marker="^",
                label="Monte Carlo American (LSM)",
            )
            quoted = [x for x in rows if x["mkt_price"] is not None]
            if quoted:
                ax[0].scatter(
                    [x["strike"] for x in quoted],
                    [x["mkt_price"] for x in quoted],
                    marker="x",
                    color="black",
                    zorder=5,
                    label="Market quote",
                )
            ax[0].axvline(ctx["spot"], color="grey", linestyle="--")
            ax[0].set(
                title="Option prices by strike (puts left of spot, calls right)",
                xlabel="Strike",
                ylabel=f"Price ({ctx['currency']})",
            )
            ax[0].legend(fontsize=8, loc="center right")
            ax[0].grid(True)

            for axis, (mc_key, bs_key, title) in zip(
                ax[1:5],
                (
                    ("mc_delta", "bs_delta", "Delta"),
                    ("mc_gamma", "bs_gamma", "Gamma"),
                    ("mc_vega", "bs_vega", "Vega (per vol point)"),
                    ("mc_theta", "bs_theta", "Theta (per calendar day)"),
                ),
            ):
                axis.plot(strikes, [x[mc_key] for x in rows], marker="o", label="Monte Carlo")
                axis.plot(
                    strikes,
                    [x[bs_key] for x in rows],
                    marker="s",
                    linestyle="--",
                    label="Black-Scholes",
                )
                axis.axvline(ctx["spot"], color="grey", linestyle=":", label="Spot (put | call)")
                axis.set(title=title, xlabel="Strike")
                axis.legend(fontsize=8)
                axis.grid(True)

            names = list(result["exotics"])
            ax[5].bar(
                range(len(names)),
                [result["exotics"][n][0] for n in names],
                yerr=[1.96 * result["exotics"][n][1] for n in names],
                capsize=3,
                alpha=0.75,
            )
            ax[5].set(
                title="Asian and barrier prices (95% CI)",
                ylabel=f"Price ({ctx['currency']})",
                xticks=range(len(names)),
                xticklabels=names,
            )
            ax[5].tick_params(axis="x", labelrotation=20, labelsize=8)
            ax[5].grid(True, axis="y")
            fig.suptitle(
                f"{ctx['symbol']} pricing results | expiry {meta['expiry']} ({meta['days']}d) | "
                f"r={meta['r']:.2%} | {meta['paths']:,} paths"
            )
            fig.tight_layout()
            tag = f"{meta['days']}d" if str(meta["expiry"]).startswith("n/a") else meta["expiry"]
            path = os.path.join(output_dir, f"{sym}_{_safe_name(tag)}_results.png")
            fig.savefig(path, dpi=160, bbox_inches="tight")
            saved.append(path)

        for p in saved:
            print(f"Saved chart: {p}")
        if can_show:
            plt.show()                       # blocks until the windows are closed
    finally:
        plt.close("all")                     # never leak figures between symbols
    return saved
