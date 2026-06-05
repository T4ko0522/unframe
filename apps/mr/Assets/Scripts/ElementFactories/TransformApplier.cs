using UnityEngine;

public static class TransformApplier
{
    public const float SlideWidthPx = 1920f;
    public const float SlideHeightPx = 1080f;

    // 1920px x 1080px を 1.92m x 1.08m として扱う
    public const float MeterPerPixel = 0.001f;

    // zは最初から大きく動かすとレイアウトが崩れやすいので、小さめに使う
    public const float LayoutDepthPerUnit = 0.0001f;

    // 実機確認済み: textの見た目は fontSize / 100 がちょうどよい
    public const float TextScaleDivisor = 100f;

    public static Vector3 ToUnityCenterPosition(ManifestTransform transform)
    {
        if (transform == null)
        {
            return Vector3.zero;
        }

        ManifestVector3 position = transform.position;
        ManifestVector3 scale = transform.scale;

        float px = position != null ? position.x : 0f;
        float py = position != null ? position.y : 0f;
        float pz = position != null ? position.z : 0f;

        float widthPx = scale != null ? scale.x : 0f;
        float heightPx = scale != null ? scale.y : 0f;

        // JSONのpositionは左上なので、Unity配置用に中心へ変換
        float centerX = px + widthPx / 2f;
        float centerY = py + heightPx / 2f;

        // プレゼン左上原点 -> Unity中央原点
        float x = (centerX - SlideWidthPx / 2f) * MeterPerPixel;
        float y = (SlideHeightPx / 2f - centerY) * MeterPerPixel;

        // zが大きいものほど手前にしたい想定。
        // 逆に見える場合は - を + に変える。
        float z = -pz * LayoutDepthPerUnit;

        return new Vector3(x, y, z);
    }

    public static Vector2 ToUnitySize(ManifestTransform transform)
    {
        if (transform == null || transform.scale == null)
        {
            return Vector2.zero;
        }

        return new Vector2(
            Mathf.Abs(transform.scale.x) * MeterPerPixel,
            Mathf.Abs(transform.scale.y) * MeterPerPixel
        );
    }

    public static Vector3 ToFlatEulerAngles(ManifestTransform transform)
    {
        if (transform == null || transform.rotation == null)
        {
            return Vector3.zero;
        }

        ManifestVector3 rotation = transform.rotation;

        // 2D平面要素は、y軸の向きが反転しているのでZ回転を反転
        return new Vector3(
            rotation.x,
            rotation.y,
            -rotation.z
        );
    }

    public static Vector3 ToModelEulerAngles(ManifestTransform transform)
    {
        if (transform == null || transform.rotation == null)
        {
            return Vector3.zero;
        }

        ManifestVector3 rotation = transform.rotation;

        // 3DモデルはまずJSONの回転値をそのまま使う
        return new Vector3(
            rotation.x,
            rotation.y,
            rotation.z
        );
    }

    public static void ApplyFlatPlane(GameObject obj, ManifestTransform transform)
    {
        if (obj == null || transform == null)
        {
            return;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform);
        obj.transform.localEulerAngles = ToFlatEulerAngles(transform);

        Vector2 size = ToUnitySize(transform);
        obj.transform.localScale = new Vector3(size.x, size.y, 1f);
    }

    public static float ApplyTextObject(
        GameObject obj,
        ManifestTransform transform,
        float fontSizePx
    )
    {
        if (obj == null || transform == null)
        {
            return 1f;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform);
        obj.transform.localEulerAngles = ToFlatEulerAngles(transform);

        float textScale = Mathf.Max(fontSizePx / TextScaleDivisor, 0.001f);
        obj.transform.localScale = new Vector3(textScale, textScale, 1f);

        return textScale;
    }

    public static void ApplyModelContainer(GameObject obj, ManifestTransform transform)
    {
        if (obj == null || transform == null)
        {
            return;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform);
        obj.transform.localEulerAngles = ToModelEulerAngles(transform);

        Vector2 targetSize = ToUnitySize(transform);

        // まずはJSON上の表示枠の大きい方に合わせる
        float uniformScale = Mathf.Max(targetSize.x, targetSize.y);
        if (uniformScale <= 0f)
        {
            uniformScale = 1f;
        }

        obj.transform.localScale = Vector3.one * uniformScale;
    }
}