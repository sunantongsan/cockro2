-- Pixel rectangles in the 1024 x 1024 image owned by the experience creator.
local atlas = "rbxassetid://102504151284822"
local sprites = {
    Welcome = {1, 1, 480, 852},
    Lotus = {483, 1, 450, 810},
    Celebration = {3, 858, 160, 160},
    Duck = {166, 858, 144, 144},
    DuckLook = {312, 858, 144, 144},
    Pot = {460, 854, 168, 168},
    PotLook = {630, 854, 168, 168},
}
local Art = {}
function Art.draw(parent, name)
    local rect = assert(sprites[name], name)
    local image = Instance.new("ImageLabel")
    image.Name = name
    image.BackgroundTransparency = 1
    image.BorderSizePixel = 0
    image.Size = UDim2.fromScale(1, 1)
    image.ImageRectOffset = Vector2.new(rect[1], rect[2])
    image.ImageRectSize = Vector2.new(rect[3], rect[4])
    image.Image = atlas
    image.ScaleType = Enum.ScaleType.Stretch
    image.Parent = parent
    return image
end
return Art
