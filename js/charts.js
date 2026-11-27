/* global echarts */

// the series colours, lighter in the dark theme so they stand out from the background
const palettes = {
		light: ["#1f396f", "#00713d", "#d62330", "#fb5d36", "#6b4598", "#f9bc5b", "#00b9ea"],
		dark: ["#7d9ee0", "#4cc38a", "#ff6b6b", "#ff9a6b", "#b18cf0", "#f9cf7b", "#4dd4f5"]
	},
	outcomeColors = {
		Smooth: "#00a35c",
		Friction: "#f9bc5b",
		Degraded: "#fb5d36",
		Blocked: "#d62330"
	},
	dark = matchMedia("(prefers-color-scheme: dark)"),

	// format a value as a percentage, or a number with thousand separators
	percent = value => value === null || value === undefined ? "–" : (Math.round(value * 10) / 10) + "%",
	number = value => value === null || value === undefined ? "–" : value.toLocaleString(undefined, {maximumFractionDigits: 2}),

	// the options every cartesian chart shares, with every category labelled along the bottom, wrapping long ones, and room on the right for a second axis
	cartesian = (categories, title, yAxis, series, labels = {hideOverlap: true}) => ({
		legend: {top: 0, type: "scroll"},
		tooltip: {trigger: "axis"},
		grid: {left: 72, right: Array.isArray(yAxis) ? 72 : 24, top: 48, bottom: title ? 64 : 48},
		xAxis: {type: "category", data: categories, name: title, nameLocation: "middle", nameGap: 40, axisLabel: Object.assign({overflow: "break", width: 90}, labels)},
		yAxis: yAxis,
		series: series
	}),

	// a value axis, optionally formatted as percentages, titled beside its labels
	axis = (name, format, extra = {}) => Object.assign({
		type: "value",
		name: name,
		nameLocation: "middle",
		nameGap: 52,
		min: 0,
		axisLabel: {formatter: format}
	}, extra),

	// a line series from one field of the rows
	line = (name, rows, field, extra = {}) => Object.assign({
		type: "line",
		name: name,
		data: rows.map(row => row[field]),
		showSymbol: false,
		connectNulls: false
	}, extra),

	// the ECharts options of each chart, built from the rows the simulation sends
	definitions = {
		exclusion: chart => cartesian(chart.rows.map(row => row.epoch), "Day", axis("% degraded or blocked", "{value}%"),
			chart.series.map((name, i) => line(name, chart.rows, "s" + i, {tooltip: {valueFormatter: percent}}))
		),
		outcomes: chart => cartesian(chart.rows.map(row => row.cohort), "", axis("% of legitimate requests", "{value}%", {max: 100}),
			["Smooth", "Friction", "Degraded", "Blocked"].map(name => ({
				type: "bar",
				name: name,
				data: chart.rows.map(row => row[name.toLowerCase()]),
				itemStyle: {color: outcomeColors[name]},
				tooltip: {valueFormatter: percent}
			})),
			{interval: 0}
		),
		deciles: chart => cartesian(chart.rows.map(row => row.decile), "Privilege", axis("% degraded or blocked", "{value}%"), [{
			type: "bar",
			name: "Legitimate requests degraded or blocked",
			data: chart.rows.map(row => row.excluded),
			itemStyle: {color: outcomeColors.Degraded},
			tooltip: {valueFormatter: percent}
		}]),
		abuse: chart => cartesian(chart.rows.map(row => row.epoch), "Day", axis("Abusive requests", "{value}"), [
			line("Admitted", chart.rows, "admitted", {itemStyle: {color: outcomeColors.Blocked}, areaStyle: {opacity: 0.15}}),
			line("Blocked", chart.rows, "blocked", {itemStyle: {color: outcomeColors.Smooth}, lineStyle: {type: "dashed"}})
		]),
		sites: chart => cartesian(chart.rows.map(row => row.site), "Websites by popularity rank", axis("% of admitted requests", "{value}%"), [{
			type: "bar",
			name: "Abusive share of admitted requests",
			data: chart.rows.map(row => row.abuse),
			itemStyle: {color: outcomeColors.Blocked},
			tooltip: {valueFormatter: percent}
		}], {interval: 0}),
		anonymity: chart => cartesian(chart.rows.map(row => row.epoch), "Day", axis("Issuers", "{value}"), [
			line("Effective anonymity set (2^entropy)", chart.rows, "effective", {areaStyle: {opacity: 0.15}, tooltip: {valueFormatter: number}}),
			line("Anchor Set size", chart.rows, "nominal", {lineStyle: {type: "dashed"}, tooltip: {valueFormatter: number}})
		]),
		contexts: chart => cartesian(chart.rows.map(row => row.bucket), "Presentations per context per day", axis("% of contexts", "{value}%"), [{
			type: "bar",
			name: "Contexts",
			data: chart.rows.map(row => row.contexts),
			tooltip: {valueFormatter: percent}
		}]),
		types: chart => ({
			legend: {top: 0, type: "scroll"},
			tooltip: {trigger: "item", valueFormatter: number},
			series: [{
				type: "pie",
				name: "Redemptions",
				radius: ["45%", "70%"],
				center: ["50%", "56%"],
				label: {formatter: "{b} ({d}%)"},
				data: chart.rows.map(row => ({name: row.type, value: row.redemptions}))
			}]
		}),
		concentration: chart => cartesian(chart.rows.map(row => row.epoch), "Day", [
			axis("HHI", "{value}", {max: 10000}),
			axis("Top 3 share", "{value}%", {max: 100, position: "right", splitLine: {show: false}})
		], [
			line("HHI of redemptions by issuer", chart.rows, "hhi", {areaStyle: {opacity: 0.15}, tooltip: {valueFormatter: number}}),
			line("Share of the top 3 issuers", chart.rows, "top3", {yAxisIndex: 1, lineStyle: {type: "dashed"}, tooltip: {valueFormatter: percent}})
		]),

		// the sankey takes each column's names as nodes at a fixed depth, and adds the rows into links between neighbouring columns
		flows: chart => {
			const columns = ["cohort", "source", "outcome"],
				nodes = new Map(),
				links = new Map();
			chart.rows.forEach(row => {
				columns.forEach((column, depth) => {
					nodes.set(row[column], {name: row[column], depth: depth, itemStyle: outcomeColors[row[column]] ? {color: outcomeColors[row[column]]} : undefined});
					if (depth > 0) {
						const key = row[columns[depth - 1]] + "\u0000" + row[column];
						links.set(key, (links.get(key) || 0) + row.requests);
					}
				});
			});
			return {
				tooltip: {trigger: "item", valueFormatter: number},
				series: [{
					type: "sankey",
					left: 8,
					right: 90,
					top: 16,
					bottom: 16,
					nodeAlign: "justify",
					emphasis: {focus: "adjacency"},
					lineStyle: {color: "gradient", opacity: 0.4},
					data: [...nodes.values()],
					links: [...links].map(([key, value]) => {
						const [source, target] = key.split("\u0000");
						return {source, target, value};
					})
				}]
			};
		}
	};

// draw the charts of each snapshot in place, redrawing in the new theme when the colour scheme changes
export default root => {
	const charts = new Map();
	let last = null;

	// create a chart in each slot, in the current theme, resizing with its slot
	const init = () => {
			root.querySelectorAll("[data-chart]").forEach(slot => {
				const chart = echarts.init(slot, dark.matches ? "dark" : null, {renderer: "svg"});
				charts.set(slot.dataset.chart, chart);
				new ResizeObserver(() => chart.resize()).observe(slot);
			});
		},

		// draw a snapshot, saying when a chart has nothing to show yet
		update = snapshot => {
			const theme = dark.matches ? "dark" : "light";
			last = snapshot;
			charts.forEach((chart, name) => {
				const data = snapshot.charts[name],
					empty = !data || !data.rows.length || (data.series && !data.series.length),
					option = empty ? {title: {text: "No data yet", left: "center", top: "middle", textStyle: {fontSize: 13, fontWeight: "normal"}}, series: []} : definitions[name](data);
				chart.setOption(Object.assign({
					backgroundColor: "transparent",
					color: palettes[theme],
					textStyle: {fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif"},
					animationDurationUpdate: 300,
					title: {show: empty}
				}, option), {replaceMerge: ["series", "xAxis", "yAxis"]});
			});
		};

	// rebuild the charts in the other theme when the colour scheme changes
	dark.addEventListener("change", () => {
		charts.forEach(chart => chart.dispose());
		charts.clear();
		init();
		if (last !== null) {
			update(last);
		}
	});

	init();
	return {update};
};
