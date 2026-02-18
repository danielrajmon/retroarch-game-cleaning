import { GameList } from "./GameList.ts";
import { HtmlReporter } from "./HtmlReporter.ts";
import { SubFolder } from "./SubFolder.ts";
import { getRegionPreference, getRegionCode, getBestRegionCode, REGIONS, type ValidRegion } from "./Regions.ts";
import { processVersionProperties } from "./Version.ts";
import { processLanguageProperties } from "./Language.ts";
import express from "express";
import { watch } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type { Response } from "express";
import type { FileInfo } from "./GameList.ts";

function processPreferredProperties(fileMap: Map<string, FileInfo>, preferredProperties?: string[]): void {
	if (!preferredProperties || preferredProperties.length === 0) return;

	for (const fileInfo of fileMap.values()) {
		if (fileInfo.properties) {
			let count = 0;
			// Count and remove preferred properties
			fileInfo.properties = fileInfo.properties.filter(prop => {
				if (preferredProperties.includes(prop)) {
					// Only count for files without removal reason
					if (!fileInfo.removalReason) {
						count++;
					}
					return false; // Remove from properties array
				}
				return true; // Keep non-preferred properties
			});

			if (count > 0) {
				fileInfo.preferredPropertyCount = count;
			}
		}
	}
}

function processIgnoredProperties(fileMap: Map<string, FileInfo>, ignoredProperties?: string[]): void {
	if (!ignoredProperties || ignoredProperties.length === 0) return;

	for (const fileInfo of fileMap.values()) {
		if (!fileInfo.removalReason && fileInfo.properties) {
			const toIgnore: string[] = [];
			fileInfo.properties = fileInfo.properties.filter(prop => {
				if (ignoredProperties.includes(prop)) {
					toIgnore.push(prop);
					return false;
				}
				return true;
			});

			if (toIgnore.length > 0) {
				fileInfo.ignored = toIgnore;
			}
		}
	}
}

function processSkippedFiles(
	fileMap: Map<string, FileInfo>,
	skippedFiles?: string[]
): void {
	if (!skippedFiles || skippedFiles.length === 0) return;
	const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
	const skippedSet = new Set(skippedFiles.map(normalizeName));

	for (const [filename, fileInfo] of fileMap.entries()) {
		if (skippedSet.has(normalizeName(filename))) {
			if (fileInfo.accepted !== 1) {
				fileInfo.accepted = 0;
			}
			fileInfo.removalReason = "forbidden file";
			fileInfo.destinationSubDir = SubFolder.Forbidden;
		}
	}
}

function processExplicitlyAdded(fileMap: Map<string, FileInfo>, explicitlyAddGames?: string[]): void {
	if (!explicitlyAddGames || explicitlyAddGames.length === 0) return;
	const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
	const explicitSet = new Set(explicitlyAddGames.map(normalizeName));

	for (const [filename, fileInfo] of fileMap.entries()) {
		if (explicitSet.has(normalizeName(filename))) {
			fileInfo.accepted = 1;
		}
	}
}

function processForbiddenRegions(
	fileMap: Map<string, FileInfo>,
	forbiddenRegions?: string[],
	preferenceOrder?: readonly string[]
): void {
	if (!forbiddenRegions || forbiddenRegions.length === 0) return;

	for (const fileInfo of fileMap.values()) {
		if (fileInfo.removalReason || !fileInfo.region) continue;
		if (fileInfo.accepted === 1) continue;

		const regionNames = fileInfo.region.split(/[,&]/).map(r => r.trim());
		const regionCodes = regionNames.map(name => REGIONS[name as ValidRegion]).filter(Boolean);

		// Check if the file contains any preferred regions
		let hasPreferredRegion = false;
		if (preferenceOrder && preferenceOrder.length > 0) {
			for (const regionCode of regionCodes) {
				if (preferenceOrder.includes(regionCode)) {
					hasPreferredRegion = true;
					break;
				}
			}
		}

		// Only mark as forbidden if it has no preferred regions
		if (!hasPreferredRegion) {
			for (const regionCode of regionCodes) {
				if (forbiddenRegions.includes(regionCode)) {
					fileInfo.removalReason = "forbidden region";
					fileInfo.destinationSubDir = SubFolder.RegionForbidden;
					break;
				}
			}
		}
	}
}

function processForbiddenLanguages(
	fileMap: Map<string, FileInfo>,
	forbiddenLanguages?: string[]
): void {
	if (!forbiddenLanguages || forbiddenLanguages.length === 0) return;

	for (const fileInfo of fileMap.values()) {
		if (fileInfo.removalReason || !fileInfo.language) continue;
		if (fileInfo.accepted === 1) continue;

		for (const lang of fileInfo.language) {
			if (forbiddenLanguages.includes(lang)) {
				fileInfo.removalReason = "forbidden language";
				fileInfo.destinationSubDir = SubFolder.RegionForbidden;
				break;
			}
		}
	}
}

function deduplicateByRegion(
	fileMap: Map<string, FileInfo>,
	preferenceOrder: string[]
): void {
	const titleGroups = new Map<string, Array<{ filename: string; fileInfo: FileInfo; preferenceScore: number }>>();

	for (const [filename, fileInfo] of fileMap.entries()) {
		if (fileInfo.removalReason || fileInfo.accepted === 1) continue;

		const title = fileInfo.title;
		if (!title) continue;

		if (!titleGroups.has(title)) {
			titleGroups.set(title, []);
		}

		const preferenceScore = fileInfo.region ? getRegionPreference(fileInfo.region, preferenceOrder) : 0;
		titleGroups.get(title)!.push({ filename, fileInfo, preferenceScore });
	}

	for (const group of titleGroups.values()) {
		if (group.length <= 1) continue;

		// Sort by region preference first, then by version (higher is better), then by preferred properties
		group.sort((a, b) => {
			const regionDiff = b.preferenceScore - a.preferenceScore;
			if (regionDiff !== 0) return regionDiff;
			// If region preference is the same, prefer higher version
			const aVersion = a.fileInfo.version ?? 0;
			const bVersion = b.fileInfo.version ?? 0;
			if (aVersion !== bVersion) return bVersion - aVersion;
			// If version is the same, prefer more preferred properties
			const aPreferredCount = a.fileInfo.preferredPropertyCount ?? 0;
			const bPreferredCount = b.fileInfo.preferredPropertyCount ?? 0;
			return bPreferredCount - aPreferredCount;
		});

		const bestVersion = group[0]!;
		const winningRegionCode = bestVersion.fileInfo.region
			? getBestRegionCode(bestVersion.fileInfo.region, preferenceOrder).toLowerCase()
			: "??";
		const duplicates = group.slice(1);

		for (const duplicate of duplicates) {
			const duplicateRegionCode = duplicate.fileInfo.region
				? getRegionCode(duplicate.fileInfo.region).toLowerCase()
				: "??";

			// Determine removal reason based on what differentiated the files
			if (duplicate.preferenceScore !== bestVersion.preferenceScore) {
				// Different region preference
				duplicate.fileInfo.removalReason = winningRegionCode;
				duplicate.fileInfo.destinationSubDir = SubFolder.RegionDuplicate;
			} else {
				const bestVer = bestVersion.fileInfo.version ?? 0;
				const dupVer = duplicate.fileInfo.version ?? 0;

				if (bestVer !== dupVer) {
					// Same region but different version
					duplicate.fileInfo.removalReason = "version";
					duplicate.fileInfo.destinationSubDir = SubFolder.RegionVersion;
				} else {
					const bestPreferred = bestVersion.fileInfo.preferredPropertyCount ?? 0;
					const dupPreferred = duplicate.fileInfo.preferredPropertyCount ?? 0;

					if (bestPreferred !== dupPreferred) {
						// Same region and version but different preferred properties
						duplicate.fileInfo.removalReason = "preferred";
						duplicate.fileInfo.destinationSubDir = SubFolder.RegionVersion;
					} else {
						// Same region, version, and preferred properties - unknown difference
						// Don't set removal reason - this needs investigation
						// Just mark with ERROR property so it shows up as unknown
						if (!duplicate.fileInfo.properties) {
							duplicate.fileInfo.properties = [];
						}
						duplicate.fileInfo.properties.push("ERROR");
					}
				}
			}
		}
	}
}

function validateRegionConfiguration(fileMap: Map<string, FileInfo>, preferenceOrder: string[], forbiddenRegions?: string[]): void {
	const configuredRegions = new Set([...preferenceOrder, ...(forbiddenRegions ?? [])]);
	const unconfiguredRegions = new Set<string>();

	for (const fileInfo of fileMap.values()) {
		if (!fileInfo.region) continue;

		const regionNames = fileInfo.region.split(/[,&]/).map(r => r.trim());
		for (const regionName of regionNames) {
			const regionCode = REGIONS[regionName as ValidRegion];
			if (regionCode && !configuredRegions.has(regionCode)) {
				unconfiguredRegions.add(regionCode);
			}
		}
	}

	if (unconfiguredRegions.size > 0) {
		throw new Error(
			`Found region(s) not configured in regionPreferenceOrder or forbiddenRegions: ${Array.from(unconfiguredRegions).join(", ")}`
		);
	}
}

type PlatformActionInfo = {
	platformId: string;
	folder: string;
	removedFolder: string;
	removedFolderLabel: string;
	removedFiles: string[];
	unknownCount: number;
};

function getUnknownCount(fileMap: Map<string, FileInfo>): number {
	let unknownCount = 0;
	for (const fileInfo of fileMap.values()) {
		const isAccepted = fileInfo.accepted === 1;
		if (fileInfo.properties && fileInfo.properties.length > 0) {
			if (!fileInfo.removalReason && !isAccepted) {
				unknownCount++;
			}
		}
	}
	return unknownCount;
}

function getRemovedFiles(fileMap: Map<string, FileInfo>): string[] {
	const removed: string[] = [];
	for (const [filename, fileInfo] of fileMap.entries()) {
		if (fileInfo.removalReason) {
			removed.push(filename);
		}
	}
	return removed;
}

async function generateReport(platformName: string, availablePlatforms: Array<{ id: string; name: string }>) {
	const gameList = new GameList();
	const platform = await gameList.loadPlatform(platformName);
	const fileMap = await gameList.readDirectoryFiles(
		platform.folder,
		platform.exclusionRules,
		platform.notLanguages,
		platform.notRegions,
		platform.explicitlyAddGames
	);
	const preferenceOrder = platform.regionPreferenceOrder ?? ["WW", "US", "EU", "JP"];

	validateRegionConfiguration(fileMap, preferenceOrder, platform.forbiddenRegions);

	processExplicitlyAdded(fileMap, platform.explicitlyAddGames);
	processForbiddenRegions(fileMap, platform.forbiddenRegions, preferenceOrder);
	processSkippedFiles(fileMap, platform.skippedFiles);

	// Parse properties and extract version BEFORE deduplication
	gameList.parsePropertiesForFiles(fileMap, platform.notLanguages, platform.notRegions);
	processVersionProperties(fileMap);
	processLanguageProperties(fileMap);
	processPreferredProperties(fileMap, platform.preferredProperties);
	processForbiddenLanguages(fileMap, platform.forbiddenLanguages);

	deduplicateByRegion(fileMap, preferenceOrder);

	processIgnoredProperties(fileMap, platform.ignoredProperties);

	const reporter = new HtmlReporter();
	const platformDisplayName = platform.platformName ?? platform.platormName ?? platformName;
	const removedFolderLabel = `${basename(platform.folder)} - removed`;
	const html = reporter.generateHtml(platformName, platformDisplayName, fileMap, availablePlatforms, removedFolderLabel);

	const actionInfo: PlatformActionInfo = {
		platformId: platformName,
		folder: platform.folder,
		removedFolder: `${platform.folder} - removed`,
		removedFolderLabel,
		removedFiles: getRemovedFiles(fileMap),
		unknownCount: getUnknownCount(fileMap),
	};

	// Clear the map to help with garbage collection
	fileMap.clear();

	return { html, actionInfo };
}

async function main() {
	// Add process-level error handlers to prevent crashes
	process.on('uncaughtException', (error) => {
		console.error('❌ Uncaught Exception:', error);
		// Don't exit, just log the error
	});

	process.on('unhandledRejection', (reason, promise) => {
		console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
		// Don't exit, just log the error
	});

	const gameList = new GameList();
	const availablePlatforms = await gameList.getAllPlatforms();

	if (availablePlatforms.length === 0) {
		console.error("No platforms found in settings.json");
		process.exit(1);
	}

	console.log(`Found ${availablePlatforms.length} platform(s):`);
	availablePlatforms.forEach(p => console.log(`  - ${p.name} (${p.id})`));
	console.log("\nGenerating initial reports...\n");

	const platformCache = new Map<string, string>();
	const platformActionCache = new Map<string, PlatformActionInfo>();
	let hadError = false;

	for (const platform of availablePlatforms) {
		try {
			console.log(`Generating report for ${platform.name}...`);
			const report = await generateReport(platform.id, availablePlatforms);
			platformCache.set(platform.id, report.html);
			platformActionCache.set(platform.id, report.actionInfo);
			console.log(`✅ ${platform.name} ready`);
		} catch (error) {
			console.error(`❌ Error generating report for ${platform.name}:`, error);
			hadError = true;
		}
	}

	if (hadError) {
		process.exit(1);
	}

	const clients: Response[] = [];
	const app = express();
	const port = 3000;
	app.use(express.json());

	// Prevent EventEmitter max listeners warnings
	app.setMaxListeners(0);

	app.get("/", (req, res) => {
		res.redirect(`/${availablePlatforms[0]!.id}`);
	});

	app.get("/events", (req, res) => {
		const formatConnectionError = (err: unknown): string => {
			if (!err || typeof err !== "object") return "Unknown error";
			const maybeErr = err as { code?: string; message?: string };
			if (maybeErr.code === "ECONNRESET") return "Connection reset by peer";
			if (maybeErr.message === "aborted") return "Request aborted";
			return maybeErr.message ?? "Unknown error";
		};
		res.setHeader("Content-Type", "text/event-stream");
		res.setHeader("Cache-Control", "no-cache");
		res.setHeader("Connection", "keep-alive");
		res.setHeader("X-Accel-Buffering", "no");

		// Set a timeout to prevent hanging connections
		req.setTimeout(0); // Disable timeout for SSE

		res.flushHeaders();

		res.write(": connected\n\n");

		clients.push(res);
		console.log(`✅ Client connected. Active clients: ${clients.length}`);

		const keepAlive = setInterval(() => {
			try {
				if (!res.writableEnded && !res.destroyed) {
					res.write(": keepalive\n\n");
				} else {
					clearInterval(keepAlive);
				}
			} catch (error) {
				console.error("Error in keepalive:", error);
				clearInterval(keepAlive);
			}
		}, 30000);

		let cleanupCalled = false;
		const cleanup = () => {
			if (cleanupCalled) return;
			cleanupCalled = true;

			const index = clients.indexOf(res);
			if (index > -1) {
				clients.splice(index, 1);
				console.log(`❌ Client disconnected. Active clients: ${clients.length}`);
			}
			clearInterval(keepAlive);

			// Remove all listeners to prevent memory leaks
			req.removeAllListeners();
			res.removeAllListeners();
		};

		req.on("close", cleanup);
		req.on("error", (err) => {
			const message = formatConnectionError(err);
			if ((err as { code?: string })?.code === "ECONNRESET" || (err as { message?: string })?.message === "aborted") {
				console.log(`⚠️ Request ended: ${message}`);
			} else {
				console.error("Request error:", err);
			}
			cleanup();
		});
		res.on("error", (err) => {
			const message = formatConnectionError(err);
			if ((err as { code?: string })?.code === "ECONNRESET" || (err as { message?: string })?.message === "aborted") {
				console.log(`⚠️ Response ended: ${message}`);
			} else {
				console.error("Response error:", err);
			}
			cleanup();
		});
		res.on("finish", cleanup);
	});

	app.post("/move-removed", async (req, res) => {
		try {
			const platformId = typeof req.body?.platformId === "string" ? req.body.platformId : "";
			if (!platformId) {
				res.status(400).json({ error: "Missing platformId" });
				return;
			}

			const actionInfo = platformActionCache.get(platformId);
			if (!actionInfo) {
				res.status(404).json({ error: `Platform "${platformId}" not found` });
				return;
			}

			if (actionInfo.unknownCount > 0) {
				res.status(409).json({ error: "Unknown games present; resolve them before moving removed files" });
				return;
			}

			if (actionInfo.removedFiles.length === 0) {
				res.json({ movedCount: 0, destination: actionInfo.removedFolder });
				return;
			}

			await mkdir(actionInfo.removedFolder, { recursive: true });
			let movedCount = 0;
			const errors: string[] = [];
			for (const filename of actionInfo.removedFiles) {
				const sourcePath = join(actionInfo.folder, filename);
				const destPath = join(actionInfo.removedFolder, filename);
				try {
					await rename(sourcePath, destPath);
					movedCount++;
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					errors.push(`${filename}: ${message}`);
				}
			}

			try {
				const report = await generateReport(platformId, availablePlatforms);
				platformCache.set(platformId, report.html);
				platformActionCache.set(platformId, report.actionInfo);
			} catch (error) {
				console.error(`❌ Error regenerating ${platformId} after move:`, error);
			}

			if (errors.length > 0) {
				console.warn(`Move completed with ${errors.length} error(s).`);
			}
			res.json({ movedCount, destination: actionInfo.removedFolder, errors });
		} catch (error) {
			console.error("Move removed error:", error);
			res.status(500).json({ error: "Failed to move removed files" });
		}
	});

	app.get("/favicon.svg", (req, res) => {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
			<rect width="100" height="100" fill="#007bff" rx="15"/>
			<text x="50" y="70" font-size="60" font-weight="bold" text-anchor="middle" fill="white">G</text>
		</svg>`;
		res.setHeader("Content-Type", "image/svg+xml");
		res.setHeader("Cache-Control", "public, max-age=86400");
		res.send(svg);
	});

	app.get("/:platform", (req, res) => {
		try {
			const platformId = req.params.platform;
			const html = platformCache.get(platformId);

			if (!html) {
				res.status(404).send(`Platform "${platformId}" not found`);
				return;
			}

			res.setHeader("Content-Type", "text/html; charset=UTF-8");
			res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
			res.setHeader("Pragma", "no-cache");
			res.setHeader("Expires", "0");
			res.send(html);
		} catch (error) {
			console.error("Error serving platform:", error);
			res.status(500).send("Internal server error");
		}
	});

	const projectDir = process.cwd();
	const settingsFile = resolve(projectDir, "settings.json");
	let reloadTimeout: NodeJS.Timeout | null = null;
	let isRegenerating = false;

	const handleFileChange = async (filename: string) => {
		console.log(`📝 File change detected: ${filename}`);
		if (reloadTimeout) clearTimeout(reloadTimeout);
		reloadTimeout = setTimeout(async () => {
			if (isRegenerating) {
				console.log("⏭️  Skipping - already regenerating");
				return;
			}

			isRegenerating = true;
			try {
				console.log(`\n🔄 Processing file change: ${filename}`);
				console.log("Regenerating reports for all platforms...");

				for (const platform of availablePlatforms) {
					try {
						const report = await generateReport(platform.id, availablePlatforms);
						platformCache.set(platform.id, report.html);
						platformActionCache.set(platform.id, report.actionInfo);
					} catch (error) {
						console.error(`❌ Error regenerating ${platform.name}:`, error);
					}
				}

				console.log("✅ All reports regenerated");

				console.log(`📡 Notifying ${clients.length} connected client(s) to reload`);
				const deadClients: Response[] = [];
				for (const client of clients) {
					try {
						if (!client.writableEnded && !client.destroyed && client.writable) {
							console.log("   Sending reload signal...");
							client.write("data: reload\n\n");
						} else {
							console.log("   Skipping dead client...");
							deadClients.push(client);
						}
					} catch (error) {
						console.error("   Error sending reload signal:", error);
						deadClients.push(client);
					}
				}

				// Clean up dead clients
				for (const deadClient of deadClients) {
					const index = clients.indexOf(deadClient);
					if (index > -1) {
						clients.splice(index, 1);
					}
				}

				if (deadClients.length > 0) {
					console.log(`🧹 Cleaned up ${deadClients.length} dead client(s). Active: ${clients.length}`);
				}

				console.log("✅ Reload signals sent\n");
			} catch (error) {
				console.error("❌ Error regenerating reports:", error);
			} finally {
				isRegenerating = false;
			}
		}, 300);
	};

	console.log(`👁️  Watching for changes in: ${projectDir}`);
	const watcher = watch(projectDir, { recursive: true }, (eventType, filename) => {
		if (!filename) return;
		const normalizedFilename = filename.replace(/\\/g, "/");

		// Ignore node_modules and other non-source directories
		if (normalizedFilename.startsWith("node_modules/") ||
			normalizedFilename.startsWith(".git/") ||
			normalizedFilename.startsWith("dist/")) {
			return;
		}

		const isTs = normalizedFilename.endsWith(".ts");
		const isPlatformJson = normalizedFilename.startsWith("platforms/") && normalizedFilename.endsWith(".json");
		if (isTs || isPlatformJson) {
			handleFileChange(filename).catch(err => {
				console.error('Error in file change handler:', err);
			});
		}
	});
	watcher.on('error', (err) => {
		console.error('Watcher error:', err);
		// Don't crash, just log the error
	});

	const settingsWatcher = watch(settingsFile, (eventType) => {
		handleFileChange("settings.json").catch(err => {
			console.error('Error handling settings change:', err);
		});
	});
	settingsWatcher.on('error', (err) => {
		console.error('Settings watcher error:', err);
		// Don't crash, just log the error
	});

	app.listen(port, () => {
		const url = `http://localhost:${port}`;
		console.log(`\n🚀 Web server running at: ${url}`);
		console.log(`\n📋 Available platforms:`);
		availablePlatforms.forEach(p => {
			console.log(`   ${url}/${p.id} - ${p.name}`);
		});
		console.log("\n📁 Watching for file changes...");
		console.log("🔥 Hot reload enabled\n");
	});
}

main().catch((error: unknown) => {
	console.error(error);
	process.exit(1);
});
