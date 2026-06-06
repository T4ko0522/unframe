using UnityEngine;

public static class TransformApplier
{
    public const float SlideWidthPx = 1280f;
    public const float SlideHeightPx = 720f;

    // 1920px x 1080px を 1.92m x 1.08m として扱う
    public const float MeterPerPixel = 0.001f;

    // zは最初から大きく動かすとレイアウトが崩れやすいので、小さめに使う
    public const float LayoutDepthPerUnit = 0.0001f;

    // 実機確認済み: textの見た目は fontSize / 100 がちょうどよい
    public const float TextScaleDivisor = 100f;

    // 同じz値の要素同士が重ならないようにする微小オフセット
    public const float ElementOrderDepthOffset = 0.00001f;

    public static Vector3 ToUnityCenterPosition(
        ManifestTransform transform,
        int elementOrder = 0
    )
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

        // JSONのpositionは左上座標なので、Unity配置用に中心座標へ変換
        float centerX = px + widthPx / 2f;
        float centerY = py + heightPx / 2f;

        // プレゼン左上原点 -> Unity中央原点
        float x = (centerX - SlideWidthPx / 2f) * MeterPerPixel;
        float y = (SlideHeightPx / 2f - centerY) * MeterPerPixel;

        // zが大きいほど手前、かつ配列の後ろの要素ほど少し手前にする。
        // 見た目が逆なら、この2行の - を + に反転する。
        float z = -pz * LayoutDepthPerUnit;
        z -= elementOrder * ElementOrderDepthOffset;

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

    public static void ApplyFlatPlane(
        GameObject obj,
        ManifestTransform transform,
        int elementOrder = 0
    )
    {
        if (obj == null || transform == null)
        {
            return;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform, elementOrder);
        obj.transform.localEulerAngles = ToFlatEulerAngles(transform);

        Vector2 size = ToUnitySize(transform);
        obj.transform.localScale = new Vector3(size.x, size.y, 1f);
    }

    public static float ApplyTextObject(
        GameObject obj,
        ManifestTransform transform,
        float fontSizePx,
        int elementOrder = 0
    )
    {
        if (obj == null || transform == null)
        {
            return 1f;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform, elementOrder);
        obj.transform.localEulerAngles = ToFlatEulerAngles(transform);

        float textScale = Mathf.Max(fontSizePx / TextScaleDivisor, 0.001f);
        obj.transform.localScale = new Vector3(textScale, textScale, 1f);

        return textScale;
    }

    public static void ApplyModelContainer(
        GameObject obj,
        ManifestTransform transform,
        int elementOrder = 0
    )
    {
        if (obj == null || transform == null)
        {
            return;
        }

        obj.transform.localPosition = ToUnityCenterPosition(transform, elementOrder);
        obj.transform.localEulerAngles = ToModelEulerAngles(transform);

        // モデルの実サイズ調整は、ロード後のchild側でRenderer.boundsを見て行う。
        obj.transform.localScale = Vector3.one;
    }
}
