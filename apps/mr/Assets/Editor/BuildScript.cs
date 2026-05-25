using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Unframe.Editor
{
    /// <summary>
    /// Unity の -executeMethod から呼ばれるバッチビルドエントリ。
    /// CI (GameCI unity-builder) とローカル PowerShell ラッパー
    /// (apps/mr/scripts/unity-local.ps1) の両方から同じメソッドを叩く。
    /// </summary>
    public static class BuildScript
    {
        public static void BuildAndroid()
        {
            RunBuild(BuildTarget.Android, BuildTargetGroup.Android, "Unframe.apk");
        }

        public static void BuildStandaloneWindows64()
        {
            RunBuild(BuildTarget.StandaloneWindows64, BuildTargetGroup.Standalone, "Unframe.exe");
        }

        private static void RunBuild(BuildTarget target, BuildTargetGroup group, string defaultFileName)
        {
            var outputPath = GetArg("-buildOutput")
                ?? Path.Combine("build", target.ToString(), defaultFileName);

            Directory.CreateDirectory(Path.GetDirectoryName(outputPath));

            var scenes = EditorBuildSettings.scenes
                .Where(s => s.enabled)
                .Select(s => s.path)
                .ToArray();

            if (scenes.Length == 0)
            {
                Debug.LogError("[BuildScript] No enabled scenes in EditorBuildSettings.");
                EditorApplication.Exit(2);
                return;
            }

            EditorUserBuildSettings.SwitchActiveBuildTarget(group, target);

            var options = new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = outputPath,
                target = target,
                options = BuildOptions.None,
            };

            Debug.Log($"[BuildScript] {target} -> {outputPath}");
            var report = BuildPipeline.BuildPlayer(options);
            var summary = report.summary;
            var ok = summary.result == BuildResult.Succeeded;

            Debug.Log($"[BuildScript] result={summary.result} size={summary.totalSize}B errors={summary.totalErrors} warnings={summary.totalWarnings}");
            EditorApplication.Exit(ok ? 0 : 1);
        }

        private static string GetArg(string name)
        {
            var args = Environment.GetCommandLineArgs();
            for (var i = 0; i < args.Length - 1; i++)
            {
                if (args[i] == name) return args[i + 1];
            }
            return null;
        }
    }
}
